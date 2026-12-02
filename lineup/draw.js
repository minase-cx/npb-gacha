export const positions = {
  捕: '捕手', 一: '一塁', 二: '二塁', 三: '三塁', 遊: '遊撃',
  左: '左翼', 中: '中堅', 右: '右翼', 指: 'DH', 投: '先発投手',
};

const leagueTeams = {
  central: new Set([
    '読売ジャイアンツ', '阪神タイガース', '横浜DeNAベイスターズ',
    '広島東洋カープ', '東京ヤクルトスワローズ', '中日ドラゴンズ',
  ]),
  pacific: new Set([
    '福岡ソフトバンクホークス', '北海道日本ハムファイターズ', 'オリックス・バファローズ',
    '東北楽天ゴールデンイーグルス', '埼玉西武ライオンズ', '千葉ロッテマリーンズ',
  ]),
};

export function playersForLeague(players, league) {
  return players.filter(player => !player.development && (
    league === 'mixed' || leagueTeams[league].has(player.team)
  ));
}

function shuffle(items, random) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function drawLineup(players, random = Math.random) {
  const pools = Object.entries(positions).map(([slot]) => ({
    slot,
    candidates: shuffle(players.filter(player => (
      slot === '指' ? player.kind !== '投手' : player.positions.includes(slot)
    )), random),
  })).sort((a, b) => a.candidates.length - b.candidates.length);

  const assignments = new Map();
  const assignedSlots = new Map();

  // Move an already picked player only if their previous slot can be refilled.
  function assign(pool, visited) {
    for (const player of pool.candidates) {
      if (visited.has(player.id)) continue;
      visited.add(player.id);
      const previous = assignedSlots.get(player.id);
      if (previous && !assign(previous, visited)) continue;
      assignments.set(pool.slot, { ...player, pos: pool.slot });
      assignedSlots.set(player.id, pool);
      return true;
    }
    return false;
  }

  if (!pools.every(pool => assign(pool, new Set()))) return null;
  const starter = assignments.get('投');
  assignments.delete('投');
  return [...shuffle(assignments.values(), random), starter];
}
