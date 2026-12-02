import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { drawLineup, playersForLeague, positions } from '../lineup/draw.js';

const { players, game_count: gameCount } = JSON.parse(
  readFileSync(new URL('../lineup/players.json', import.meta.url), 'utf8'),
);
const ids = new Map(players.map(player => [player.id, player]));

test('official dataset covers all 12 teams with unique IDs and a playable pool', () => {
  assert.equal(new Set(players.map(player => player.team)).size, 12);
  assert.equal(ids.size, players.length);
  assert.ok(gameCount > 0);
  assert.ok(players.every(player => !player.development));
  for (const player of players) {
    assert.match(player.id, /^\d+$/);
    assert.ok(player.name && player.team);
    assert.ok(player.positions.every(pos => pos in positions && pos !== '指'));
  }
});

test('500 lineups use every slot once, without duplicates or unsupported positions', () => {
  let seed = 42;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const lineups = new Set();
  for (let i = 0; i < 500; i++) {
    const result = drawLineup(players, random);
    assert.equal(result.length, 10);
    assert.equal(result[9].pos, '投');
    assert.equal(new Set(result.map(player => player.id)).size, 10);
    assert.deepEqual(new Set(result.map(player => player.pos)), new Set(Object.keys(positions)));
    for (const { id, pos } of result) {
      const player = ids.get(id);
      if (pos === '指') assert.notEqual(player.kind, '投手');
      else assert.ok(player.positions.includes(pos));
    }
    lineups.add(result.map(player => player.id).join(','));
  }
  assert.ok(lineups.size > 1);
});

test('reassigns a multi-position player when two slots draw the same candidate', () => {
  const fielders = [...'二三遊左中右'].map(pos => ({
    id: pos, kind: '外野手', positions: [pos],
  }));
  const input = [
    ...fielders,
    { id: '1', kind: '捕手', positions: ['捕', '一'] },
    { id: '2', kind: '捕手', positions: ['捕'] },
    { id: '3', kind: '内野手', positions: ['一'] },
    { id: '4', kind: '投手', positions: ['投'] },
  ];
  assert.equal(new Set(drawLineup(input, () => 0.99).map(p => p.id)).size, 10);
  assert.equal(drawLineup(input.filter(p => p.id !== '4')), null);
});

test('league selection partitions the 12 teams and both leagues can field a lineup', () => {
  const teams = pool => new Set(pool.map(player => player.team));
  const central = playersForLeague(players, 'central');
  const pacific = playersForLeague(players, 'pacific');
  const mixed = playersForLeague(players, 'mixed');
  assert.equal(teams(central).size, 6);
  assert.equal(teams(pacific).size, 6);
  assert.equal(new Set([...teams(central), ...teams(pacific)]).size, 12);
  assert.equal(central.length + pacific.length, players.length);
  assert.equal(mixed.length, players.length);
  assert.ok(teams(central).has('読売ジャイアンツ'));
  assert.ok(teams(pacific).has('福岡ソフトバンクホークス'));
  for (const pool of [central, pacific]) {
    const lineup = drawLineup(pool);
    assert.equal(lineup.length, 10);
    assert.ok(lineup.every(player => pool.includes(ids.get(player.id))));
  }
});
