import { drawLineup, playersForLeague, positions } from './draw.js?v=5';

const status = document.querySelector('#status');
const sourceNote = document.querySelector('#source-note');
const table = document.querySelector('#lineup-table');
const order = document.querySelector('#order');
const starter = document.querySelector('#starter');
const draw = document.querySelector('#draw');
const leagueButtons = [...document.querySelectorAll('[data-league]')];
const actions = document.querySelector('.actions');
const share = document.querySelector('#share');

let data;
let activeLeague;
let result;

function rowFor(player, battingOrder) {
  const row = document.createElement('tr');
  row.style.setProperty("--reveal-delay", `${(Number(battingOrder) || 10) * 42}ms`);
  const number = document.createElement('th');
  number.scope = 'row';
  number.textContent = battingOrder;
  row.append(number);

  const position = document.createElement('td');
  position.className = 'position';
  position.textContent = positions[player.pos];
  row.append(position);

  const name = document.createElement('td');
  name.className = 'player-name';
  name.textContent = player.name;
  row.append(name);

  const team = document.createElement('td');
  team.className = 'team';
  team.textContent = player.team;
  row.append(team);
  return row;
}

async function drawForLeague(league) {
  const controls = [...leagueButtons, draw, share];
  controls.forEach(button => { button.disabled = true; });
  try {
    if (!data) {
      status.textContent = '選手データを読み込んでいます。';
      data = await loadPlayers();
    }

    const players = playersForLeague(data.players, league);
    const lineup = drawLineup(players);
    if (!lineup) {
      data = undefined;
      status.textContent = '選んだ区分で全守備位置を満たせる選手データがありません。';
      return;
    }

    const reroll = activeLeague === league;
    result = lineup;
    activeLeague = league;
    order.textContent = '';
    starter.textContent = '';
    order.append(...result.slice(0, 9).map((player, i) => rowFor(player, i + 1)));
    starter.append(rowFor(result[9], '—'));
    table.hidden = false;
    actions.hidden = false;
    leagueButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.league === league));
    });
    sourceNote.textContent = `${data.first_record_season}〜${data.season}年の試合記録・対象選手${players.length}人`;
    status.textContent = reroll ? 'スタメンを再抽選しました。' : 'スタメンを抽選しました。';
  } catch {
    status.textContent = '選手データを読み込めませんでした。もう一度お試しください。';
  } finally {
    controls.forEach(button => { button.disabled = false; });
  }
}

leagueButtons.forEach(button => {
  button.addEventListener('click', () => drawForLeague(button.dataset.league));
});
draw.addEventListener('click', () => drawForLeague(activeLeague));
share.addEventListener('click', () => {
  const text = ['プロ野球スタメンガチャ', ...result.map((player, i) =>
    [i === 9 ? '先発' : i + 1, player.pos === '投' ? '' : positions[player.pos],
      player.name].filter(Boolean).join(' ')
  ), new URL("./", location.href).href].join('\n');
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text), '_blank', 'noopener');
});

async function loadPlayers() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('./players.json', {
      cache: 'no-cache',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const roster = await response.json();
    if (!Array.isArray(roster.players)) throw new Error('Invalid roster');
    return roster;
  } finally {
    clearTimeout(timeout);
  }
}
