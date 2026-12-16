import { createDraft, lockoutsForGame, picks, TOTAL_STEPS } from './draft';
import { winProbability, type Matchup, type WinModel } from './model';
import type { FearlessMode, SeriesGame, Side } from './types';

export interface Series {
  ourTeam: string;
  opponent: string;
  patch: string;
  fearless: FearlessMode;
  bestOf: 3 | 5;
  games: SeriesGame[];
}

export function emptySeries(ourTeam = 'Cloud9', opponent = '', fearless: FearlessMode = 'picks'): Series {
  return { ourTeam, opponent, patch: '', fearless, bestOf: 5, games: [] };
}

/** Start the next game of the series, carrying the Fearless lockouts forward. */
export function addGame(series: Series, ourSide: Side, poolSize = 0): Series {
  const gameNumber = series.games.length + 1;
  const locked = lockoutsForGame(series.games, gameNumber, series.fearless);
  const game: SeriesGame = {
    gameNumber,
    ourSide,
    state: createDraft(series.fearless, locked),
    winner: null,
  };
  void poolSize;
  return { ...series, games: [...series.games, game] };
}

export function updateGame(series: Series, gameNumber: number, patch: Partial<SeriesGame>): Series {
  return {
    ...series,
    games: series.games.map((game) => (game.gameNumber === gameNumber ? { ...game, ...patch } : game)),
  };
}

export function seriesScore(series: Series): { ourWins: number; theirWins: number } {
  let ourWins = 0;
  let theirWins = 0;
  for (const game of series.games) {
    if (!game.winner) continue;
    if (game.winner === game.ourSide) ourWins += 1;
    else theirWins += 1;
  }
  return { ourWins, theirWins };
}

export function seriesMatchup(series: Series, game: SeriesGame): Matchup {
  return game.ourSide === 'blue'
    ? { blueTeam: series.ourTeam, redTeam: series.opponent }
    : { blueTeam: series.opponent, redTeam: series.ourTeam };
}

export function gameIsDrafted(game: SeriesGame): boolean {
  return game.state.entries.length >= TOTAL_STEPS;
}

export function seriesToJSON(series: Series, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), series, ...extra }, null, 2);
}

const csvEscape = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** One row per game — the shape coaches already keep in a spreadsheet. */
export function seriesToCSV(series: Series, model: WinModel): string {
  const header = [
    'game',
    'our_side',
    'our_bans',
    'their_bans',
    'our_picks',
    'their_picks',
    'result',
    'model_blue_win_probability',
    'fearless_locked_champions',
  ];
  const rows = series.games.map((game) => {
    const theirSide: Side = game.ourSide === 'blue' ? 'red' : 'blue';
    const ourBans = game.state.entries.filter((e) => e.action === 'ban' && e.side === game.ourSide).map((e) => e.champion);
    const theirBans = game.state.entries.filter((e) => e.action === 'ban' && e.side === theirSide).map((e) => e.champion);
    const probability = gameIsDrafted(game) ? winProbability(game.state, model, seriesMatchup(series, game)) : null;
    return [
      String(game.gameNumber),
      game.ourSide,
      ourBans.join(' | '),
      theirBans.join(' | '),
      picks(game.state, game.ourSide).map((e) => e.champion).join(' | '),
      picks(game.state, theirSide).map((e) => e.champion).join(' | '),
      game.winner ? (game.winner === game.ourSide ? 'win' : 'loss') : 'unplayed',
      probability === null ? '' : (probability * 100).toFixed(1),
      lockoutsForGame(series.games, game.gameNumber, series.fearless).join(' | '),
    ]
      .map(csvEscape)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

/** The one-page plan a coach takes to the stage. */
export function seriesToMarkdown(series: Series, model: WinModel, extra?: { opponentNotes?: string }): string {
  const lines: string[] = [];
  const lines2: string[] = [];
  void lines2;
  lines.push(`# ${series.ourTeam} vs ${series.opponent} — Fearless series plan`);
  lines.push('');
  lines.push(`- Best of ${series.bestOf}`);
  lines.push(`- Patch: ${series.patch || 'n/a'}`);
  lines.push(
    `- Fearless mode: ${
      series.fearless === 'off' ? 'off' : series.fearless === 'picks' ? 'picked champions carry over' : 'picks and bans carry over'
    }`,
  );
  const firstSide = series.games[0]?.ourSide;
  if (firstSide) lines.push(`- Game 1 side: ${firstSide}`);
  lines.push('');
  for (const game of series.games) {
    const theirSide: Side = game.ourSide === 'blue' ? 'red' : 'blue';
    const ourBans = game.state.entries.filter((e) => e.action === 'ban' && e.side === game.ourSide).map((e) => e.champion);
    const theirBans = game.state.entries.filter((e) => e.action === 'ban' && e.side === theirSide).map((e) => e.champion);
    const result = game.winner ? (game.winner === game.ourSide ? 'won' : 'lost') : 'plan';
    lines.push(`## Game ${game.gameNumber} — ${result}`);
    lines.push('');
    lines.push(`- Our side: ${game.ourSide}`);
    lines.push(`- Our bans: ${ourBans.join(', ') || '—'}`);
    lines.push(`- Their bans: ${theirBans.join(', ') || '—'}`);
    lines.push(`- Our picks: ${picks(game.state, game.ourSide).map((e) => e.champion).join(', ') || '—'}`);
    lines.push(`- Their picks: ${picks(game.state, theirSide).map((e) => e.champion).join(', ') || '—'}`);
    if (gameIsDrafted(game)) {
      const p = winProbability(game.state, model, seriesMatchup(series, game));
      lines.push(`- Draft model: blue side ${(p * 100).toFixed(1)}% (${model.metrics.games} games of training data, CV AUC ${model.metrics.auc})`);
    }
    const locked = lockoutsForGame(series.games, game.gameNumber, series.fearless);
    if (locked.length) lines.push(`- Fearless lockouts in play: ${locked.length} champions`);
    lines.push('');
  }
  if (extra?.opponentNotes) {
    lines.push('## Opponent notes');
    lines.push('');
    lines.push(extra.opponentNotes);
    lines.push('');
  }
  return lines.join('\n');
}
