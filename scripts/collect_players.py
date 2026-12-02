#!/usr/bin/env python3
"""Generate a compact list of 2026 NPB player profile URLs from official team rosters.

Run locally (not in the visitor's browser): python3 scripts/collect_players.py
Dependencies: python3, requests, beautifulsoup4
"""
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

BASE = "https://npb.jp"
TEAMS = ("t", "db", "g", "d", "c", "s", "h", "f", "b", "e", "l", "m")
PLAYER_PATH = re.compile(r"^/bis/players/[0-9]+\.html$")
OUTPUT = Path(__file__).resolve().parent.parent / "players.json"

def main():
    session = requests.Session()
    session.headers.update({"User-Agent": "npb-gacha/1.0 (personal fan project; polite one-time roster fetch)"})
    urls = set()
    counts = {}
    for team in TEAMS:
        roster_url = f"{BASE}/bis/teams/rst_{team}.html"
        response = session.get(roster_url, timeout=25)
        response.raise_for_status()
        response.encoding = response.apparent_encoding
        soup = BeautifulSoup(response.text, "html.parser")
        text = soup.get_text(" ", strip=True)
        if "2026年度" not in text or "選手一覧" not in text:
            raise RuntimeError(f"Not a 2026 roster: {roster_url}")
        current = set()
        # Only profile links inside the 2026 roster page, never coach/staff links.
        for anchor in soup.select('a[href]'):
            absolute = urljoin(roster_url, anchor["href"])
            parsed = urlparse(absolute)
            if parsed.netloc == "npb.jp" and PLAYER_PATH.fullmatch(parsed.path):
                current.add(f"{BASE}{parsed.path}")
        if len(current) < 40:
            raise RuntimeError(f"Unexpectedly few player pages for {team}: {len(current)}")
        counts[team] = len(current)
        urls.update(current)
        print(f"{team}: {len(current)} player URLs")
        time.sleep(1.2)
    if len(urls) < 650:
        raise RuntimeError(f"Unexpectedly small 12-team roster: {len(urls)}")
    result = {
        "season": 2026,
        "source": "https://npb.jp/bis/teams/",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "team_counts": counts,
        "players": sorted(urls),
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(urls)} unique players to {OUTPUT}")

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit(f"ERROR: {error}")
