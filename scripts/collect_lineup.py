#!/usr/bin/env python3
"""Build the lineup roster from NPB registrations and official box scores."""

import argparse
import json
import re
import threading
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urljoin, urlparse
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from collect_players import BASE, PLAYER_PATH, TEAMS

POSITIONS = "捕一二三遊左中右"
KINDS = {"投手", "捕手", "内野手", "外野手"}
GAME = re.compile(r"/scores(?:_farm)?/\d{4}/\d{4}/[a-z0-9-]+/")
SCORE = re.compile(r"\d+\s*[-－–]\s*\d+")
LOCAL = threading.local()
REQUEST_LOCK = threading.Lock()
OUTPUT = Path(__file__).resolve().parents[1] / "lineup" / "players.json"


def fetch(path):
    if not hasattr(LOCAL, "session"):
        LOCAL.session = requests.Session()
        LOCAL.session.headers["User-Agent"] = "npb-gacha/1.0 (lineup fan project)"
        LOCAL.session.mount(
            "https://", HTTPAdapter(max_retries=Retry(
                total=4, backoff_factor=1, status_forcelist=(429, 500, 502, 503, 504)
            ))
        )
    with REQUEST_LOCK:
        time.sleep(0.12)
    response = LOCAL.session.get(urljoin(BASE, path), timeout=25)
    response.raise_for_status()
    return BeautifulSoup(response.content, "lxml")


def player_id(anchor):
    if anchor:
        path = urlparse(anchor["href"]).path
        if PLAYER_PATH.fullmatch(path):
            return Path(path).stem
    return None


def roster(team_code):
    path = f"/bis/teams/rst_{team_code}.html"
    page = fetch(path)
    team = page.select_one(".tenametitle").get_text(strip=True)
    season = int(re.search(r"(\d{4})年度", page.select_one(".tenamesubtitle").text)[1])
    players = []
    for section in page.select("#tedivmaintbl .rosterSub"):
        heading = section.get_text(strip=True)
        if not heading.endswith(("支配下選手", "育成選手")):
            continue
        development = heading.endswith("育成選手")
        kind = None
        table = section.find_next_sibling(class_="rosterdivlisttbl")
        for row in table.select("tr.rosterMainHead, tr.rosterPlayer"):
            label = row.select_one(".rosterPos")
            if label:
                kind = label.get_text(strip=True)
                continue
            name = row.select_one(".rosterRegister a[href]")
            if kind not in KINDS:
                continue
            pid = player_id(name)
            if pid is None:
                raise ValueError(f"Missing official profile in {path}: {row.get_text(' ', strip=True)}")
            players.append(dict(id=pid, name=" ".join(name.text.split()), team=team,
                                kind=kind, development=development))
    if len(players) < 55:
        raise ValueError(f"Incomplete roster: {path} ({len(players)})")
    return season, players


def registration_dates(path, today):
    """Use dated releases and registrations for the same team and roster class."""
    page = fetch(path)
    events = {}
    if not page.select_one("h3"):
        raise ValueError(f"Missing announcement heading: {path}")
    for cell in page.select(".pndate"):
        row = cell.find_parent("tr")
        name = row.select_one(".pnname a[href]")
        team = row.select_one(".pnteam a[href]")
        pid = player_id(name)
        if pid is None or not team:
            continue
        code = re.fullmatch(r"registered(?:dev)?_([a-z]+)\.html", Path(urlparse(team["href"]).path).name)
        if not code:
            raise ValueError(f"Unknown team in announcement: {team['href']}")
        event_date = datetime.strptime(cell.get_text(strip=True), "%Y/%m/%d").date()
        key = (code[1], pid)
        if event_date <= today:
            events[key] = max(events.get(key, date.min), event_date)
    return events


def active_roster(rosters, season, today, executor):
    paths = [
        f"/announcement/{season}/{prefix}_{action}.html"
        for prefix in ("pn", "pndev")
        for action in ("released", "registered")
    ]
    senior_release, senior_registration, dev_release, dev_registration = executor.map(
        lambda path: registration_dates(path, today), paths
    )
    players = []
    for team_code, (_, members) in zip(TEAMS, rosters, strict=True):
        for player in members:
            release, registration = (
                (dev_release, dev_registration) if player["development"]
                else (senior_release, senior_registration)
            )
            key = (team_code, player["id"])
            if key not in release or registration.get(key, date.min) > release[key]:
                players.append(player)
    return players


def game_paths(path):
    page = fetch(path)
    return {
        a["href"] for a in page.select("a[href]")
        if GAME.fullmatch(a["href"]) and SCORE.fullmatch(a.get_text(" ", strip=True))
    }


def box_score(path):
    page = fetch(path + "box.html")
    positions = defaultdict(set)
    for prefix in ("t", "b"):
        batting = page.select_one(f"#tablefix_{prefix}_b")
        pitching = page.select_one(f"#tablefix_{prefix}_p")
        if not batting or not pitching:
            raise ValueError(f"Missing box score tables: {path}")
        for cell in batting.select("tbody td.player"):
            pid = player_id(cell.select_one("a[href]"))
            if pid:
                positions[pid].update(set(cell.find_previous_sibling("td").text) & set(POSITIONS))
        first_pitcher = pitching.select_one("tbody td.player")
        if first_pitcher is None:
            raise ValueError(f"Missing pitching rows: {path}")
        # Independent farm teams can have box score entries without NPB profile IDs.
        pid = player_id(first_pitcher.select_one("a[href]"))
        if pid:
            positions[pid].add("投")
    return {pid: "".join(sorted(slots)) for pid, slots in positions.items() if slots}


def collect_games(executor, season, today, cache_path):
    schedules = [
        f"/{league}/{year}/schedule_{month:02}_detail.html"
        for year in (season - 1, season)
        for league in ("games", "farm")
        for month in range(3, (min(today.month, 10) if year == today.year else 10) + 1)
    ]
    games = sorted(set().union(*executor.map(game_paths, schedules)))
    cached = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    pending = [path for path in games if path not in cached]
    print(f"{len(games)} completed games, {len(pending)} to fetch", flush=True)

    def save():
        temporary = cache_path.with_suffix(".tmp")
        temporary.write_text(json.dumps(cached, ensure_ascii=False, separators=(",", ":")))
        temporary.replace(cache_path)

    try:
        futures = {executor.submit(box_score, path): path for path in pending}
        errors = []
        for future in as_completed(futures):
            path = futures[future]
            try:
                cached[path] = future.result()
            except Exception as error:
                errors.append(f"{path}: {error}")
                continue
            if len(cached) % 100 == 0:
                print(f"{len(cached)} cached", flush=True)
                save()
        if errors:
            raise ValueError("\n".join(errors))
    finally:
        save()

    positions = defaultdict(set)
    for path in games:
        for pid, slots in cached[path].items():
            positions[pid].update(slots)
    return positions, len(games)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path(".lineup-cache.json"))
    args = parser.parse_args()
    today = datetime.now(ZoneInfo("Asia/Tokyo")).date()
    with ThreadPoolExecutor(max_workers=8) as executor:
        rosters = list(executor.map(roster, TEAMS))
        seasons = {season for season, _ in rosters}
        if len(seasons) != 1:
            raise ValueError(f"NPB rosters are switching seasons: {seasons}")
        season = seasons.pop()
        players = active_roster(rosters, season, today, executor)
        positions, game_count = collect_games(executor, season, today, args.cache)

    for player in players:
        player["positions"] = sorted(positions[player["id"]])
    ids = {player["id"] for player in players}
    if len(ids) != len(players):
        raise ValueError("Duplicate active player IDs")
    team_counts = Counter(player["team"] for player in players)
    if len(team_counts) != len(TEAMS) or min(team_counts.values()) < 50:
        raise ValueError(f"Incomplete active roster: {dict(team_counts)}")
    counts = Counter(pos for player in players for pos in player["positions"])
    if any(counts[pos] < 20 for pos in POSITIONS + "投"):
        raise ValueError(f"Insufficient position coverage: {dict(counts)}")
    result = dict(season=season, first_record_season=season - 1,
                  game_count=game_count, players=sorted(players, key=lambda player: player["id"]))
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False) as file:
        json.dump(result, file, ensure_ascii=False, indent=2)
        file.write("\n")
    Path(file.name).replace(OUTPUT)
    print(f"{len(players)} players, position counts: {dict(counts)}")


if __name__ == "__main__":
    main()
