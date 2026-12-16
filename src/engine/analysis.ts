import type { GameRecord, Side } from './types';

/** Wilson score interval for a proportion — the honest error bar on small samples. */
export function wilson(successes: number, total: number, z = 1.96): { low: number; high: number } {
  if (total === 0) return { low: 0, high: 1 };
  const p = successes / total;
  const denominator = 1 + (z * z) / total;
  const centre = p + (z * z) / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  return {
    low: Math.max(0, (centre - margin) / denominator),
    high: Math.min(1, (centre + margin) / denominator),
  };
}

export function teamSide(game: GameRecord, team: string): Side | null {
  if (game.blueTeam === team) return 'blue';
  if (game.redTeam === team) return 'red';
  return null;
}

export function opponentOf(game: GameRecord, team: string): string | null {
  const side = teamSide(game, team);
  if (side === 'blue') return game.redTeam;
  if (side === 'red') return game.blueTeam;
  return null;
}

export function teamPicks(game: GameRecord, team: string) {
  const side = teamSide(game, team);
  if (side === 'blue') return game.bluePicks;
  if (side === 'red') return game.redPicks;
  return [];
}

export function teamBans(game: GameRecord, team: string): string[] {
  const side = teamSide(game, team);
  if (side === 'blue') return game.blueBans;
  if (side === 'red') return game.redBans;
  return [];
}

export function teamWon(game: GameRecord, team: string): boolean | null {
  const side = teamSide(game, team);
  if (!side || !game.winner) return null;
  return side === game.winner;
}

export interface ChampionStat {
  champion: string;
  picks: number;
  bans: number;
  /** Games where the team either picked or banned it. */
  presence: number;
  pickRate: number;
  banRate: number;
  presenceRate: number;
  /** Games where this champion was the team's earliest pick of the draft. */
  firstPicks: number;
  winsWhenPicked: number;
  gamesPicked: number;
  winRateWhenPicked: number | null;
  roles: Record<string, number>;
  byGameNumber: Record<string, number>;
}

export interface RolePoolEntry {
  champion: string;
  count: number;
  share: number;
}

export interface TeamReport {
  team: string;
  games: number;
  sideGames: { blue: number; red: number };
  wins: number;
  winRate: number | null;
  picks: ChampionStat[];
  bans: ChampionStat[];
  rolePool: Record<string, RolePoolEntry[]>;
  firstPickTendencies: { champion: string; count: number; share: number }[];
  /** How the champion pool shifts once Fearless removes earlier picks (game 3+). */
  fearlessShift: {
    earlyGames: number;
    lateGames: number;
    championsThatDisappear: { champion: string; earlyShare: number; lateShare: number; earlyCount: number; lateCount: number }[];
    championsThatAppear: { champion: string; earlyShare: number; lateShare: number; earlyCount: number; lateCount: number }[];
  };
  dateRange: { from: string; to: string };
  patches: string[];
  opponents: { opponent: string; games: number }[];
  /** Wilson interval around the overall win rate, for the report header. */
  winRateInterval: { low: number; high: number };
}

function emptyStat(champion: string): ChampionStat {
  return {
    champion,
    picks: 0,
    bans: 0,
    presence: 0,
    pickRate: 0,
    banRate: 0,
    presenceRate: 0,
    firstPicks: 0,
    winsWhenPicked: 0,
    gamesPicked: 0,
    winRateWhenPicked: null,
    roles: {},
    byGameNumber: {},
  };
}

/** Build the full scouting report for one team from the game records. */
export function buildTeamReport(games: GameRecord[], team: string): TeamReport {
  const teamGames = games.filter((game) => teamSide(game, team) !== null);
  const stats = new Map<string, ChampionStat>();
  const rolePool: Record<string, Map<string, number>> = {};
  const firstPickCounts = new Map<string, number>();
  const opponents = new Map<string, number>();
  const earlyCounts = new Map<string, number>();
  const lateCounts = new Map<string, number>();
  let wins = 0;
  let earlyGames = 0;
  let lateGames = 0;
  const sideGames = { blue: 0, red: 0 };
  const patches = new Set<string>();

  const get = (champion: string) => {
    let stat = stats.get(champion);
    if (!stat) {
      stat = emptyStat(champion);
      stats.set(champion, stat);
    }
    return stat;
  };

  for (const game of teamGames) {
    const side = teamSide(game, team)!;
    sideGames[side] += 1;
    if (game.patch) patches.add(game.patch);
    const opponent = opponentOf(game, team);
    if (opponent) opponents.set(opponent, (opponents.get(opponent) ?? 0) + 1);

    const won = teamWon(game, team);
    if (won) wins += 1;

    const picks = teamPicks(game, team);
    const bans = teamBans(game, team);
    const gameNumber = game.gameNumber ?? 1;
    const isLate = gameNumber >= 3;
    if (isLate) lateGames += 1;
    else earlyGames += 1;

    const pickedNames = new Set<string>();
    picks.forEach((pick, index) => {
      if (!pick.champion) return;
      pickedNames.add(pick.champion);
      const stat = get(pick.champion);
      stat.picks += 1;
      stat.gamesPicked += 1;
      if (won) stat.winsWhenPicked += 1;
      stat.byGameNumber[String(gameNumber)] = (stat.byGameNumber[String(gameNumber)] ?? 0) + 1;
      if (index === 0) {
        stat.firstPicks += 1;
        firstPickCounts.set(pick.champion, (firstPickCounts.get(pick.champion) ?? 0) + 1);
      }
      const role = pick.role && pick.role !== 'Unknown' ? pick.role : 'Unknown';
      stat.roles[role] = (stat.roles[role] ?? 0) + 1;
      if (!rolePool[role]) rolePool[role] = new Map();
      rolePool[role].set(pick.champion, (rolePool[role].get(pick.champion) ?? 0) + 1);
      const bucket = isLate ? lateCounts : earlyCounts;
      bucket.set(pick.champion, (bucket.get(pick.champion) ?? 0) + 1);
    });

    for (const ban of bans) {
      if (!ban) continue;
      get(ban).bans += 1;
    }

    for (const champion of new Set([...pickedNames, ...bans.filter(Boolean)])) {
      get(champion).presence += 1;
    }
  }

  const total = teamGames.length || 1;
  const statList = [...stats.values()];
  for (const stat of statList) {
    stat.pickRate = stat.picks / total;
    stat.banRate = stat.bans / total;
    stat.presenceRate = stat.presence / total;
    stat.winRateWhenPicked = stat.gamesPicked > 0 ? stat.winsWhenPicked / stat.gamesPicked : null;
  }

  const rolePoolOut: Record<string, RolePoolEntry[]> = {};
  for (const [role, counts] of Object.entries(rolePool)) {
    const roleTotal = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
    rolePoolOut[role] = [...counts.entries()]
      .map(([champion, count]) => ({ champion, count, share: count / roleTotal }))
      .sort((a, b) => b.count - a.count);
  }

  const shiftEntries = [...new Set([...earlyCounts.keys(), ...lateCounts.keys()])].map((champion) => {
    const earlyCount = earlyCounts.get(champion) ?? 0;
    const lateCount = lateCounts.get(champion) ?? 0;
    return {
      champion,
      earlyCount,
      lateCount,
      earlyShare: earlyGames ? earlyCount / earlyGames : 0,
      lateShare: lateGames ? lateCount / lateGames : 0,
    };
  });
  const byDrop = [...shiftEntries].sort((a, b) => b.earlyShare - a.earlyShare - (b.lateShare - a.lateShare) || b.earlyCount - a.earlyCount);
  const disappear = shiftEntries
    .filter((e) => e.earlyCount > 0 && e.lateShare < e.earlyShare)
    .sort((a, b) => b.earlyShare - b.lateShare - (a.earlyShare - a.lateShare))
    .slice(0, 6);
  const appear = shiftEntries
    .filter((e) => e.lateCount > 0 && e.lateShare > e.earlyShare)
    .sort((a, b) => b.lateShare - b.earlyShare - (a.lateShare - a.earlyShare))
    .slice(0, 6);
  void byDrop;

  const dates = teamGames.map((g) => g.date).filter(Boolean).sort();

  return {
    team,
    games: teamGames.length,
    sideGames,
    wins,
    winRate: teamGames.length ? wins / teamGames.length : null,
    winRateInterval: wilson(wins, teamGames.length),
    picks: statList.filter((s) => s.picks > 0).sort((a, b) => b.picks - a.picks),
    bans: statList.filter((s) => s.bans > 0).sort((a, b) => b.bans - a.bans),
    rolePool: rolePoolOut,
    firstPickTendencies: [...firstPickCounts.entries()]
      .map(([champion, count]) => ({ champion, count, share: count / (teamGames.length || 1) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    fearlessShift: { earlyGames, lateGames, championsThatDisappear: disappear, championsThatAppear: appear },
    dateRange: { from: dates[0] ?? '', to: dates[dates.length - 1] ?? '' },
    patches: [...patches].sort(),
    opponents: [...opponents.entries()].map(([opponent, games]) => ({ opponent, games })).sort((a, b) => b.games - a.games),
  };
}

/** Head-to-head record between two teams. */
export function headToHead(games: GameRecord[], teamA: string, teamB: string) {
  const h2h = games.filter((game) => {
    const teams = [game.blueTeam, game.redTeam];
    return teams.includes(teamA) && teams.includes(teamB);
  });
  const aWins = h2h.filter((game) => teamWon(game, teamA)).length;
  return { games: h2h.length, teamAWins: aWins, teamBWins: h2h.length - aWins, records: h2h };
}

/** Teams ranked by number of games in the dataset. */
export function listTeams(games: GameRecord[]): string[] {
  const counts = new Map<string, number>();
  for (const game of games) {
    for (const team of [game.blueTeam, game.redTeam]) {
      if (!team) continue;
      counts.set(team, (counts.get(team) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([team]) => team);
}
