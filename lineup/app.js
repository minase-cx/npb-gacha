import { drawLineup, positions } from './draw.js?v=3';

const status = document.querySelector('#status');
const sourceNote = document.querySelector('#source-note');
const table = document.querySelector('#lineup-table');
const order = document.querySelector('#order');
const starter = document.querySelector('#starter');
const draw = document.querySelector('#draw');
const share = document.querySelector('#share');

let players;
let result;

function rowFor(player, battingOrder) {
  const row = document.createElement('tr');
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

function redraw() {
  const firstDraw = !result;
  result = drawLineup(players);
  if (!result) {
    status.textContent = '全守備位置を満たせる選手データがありません。';
    players = undefined;
    return;
  }
  order.textContent = '';
  starter.textContent = '';
  order.append(...result.slice(0, 9).map((player, i) => rowFor(player, i + 1)));
  starter.append(rowFor(result[9], '—'));
  table.hidden = false;
  share.hidden = false;
  draw.textContent = 'スタメンを再抽選';
  status.textContent = firstDraw ? 'スタメンを抽選しました。' : 'スタメンを再抽選しました。';
}

draw.addEventListener('click', async () => {
  draw.disabled = true;
  try {
    if (!players) {
      status.textContent = '選手データを読み込んでいます。';
      await loadPlayers();
    }
    redraw();
  } catch {
    status.textContent = '選手データを読み込めませんでした。もう一度ガチャをひいてください。';
  } finally {
    draw.disabled = false;
  }
});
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
    const data = await response.json();
    players = data.players.filter(player => !player.development);
    sourceNote.textContent = `${data.first_record_season}〜${data.season}年の試合記録・対象選手${players.length}人`;
  } finally {
    clearTimeout(timeout);
  }
}
