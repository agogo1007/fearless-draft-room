import type {
  Action,
  Champion,
  DraftEntry,
  DraftState,
  DraftStep,
  FearlessMode,
  SeriesGame,
  Side,
} from './types';

/**
 * The professional League of Legends draft order: 10 bans and 10 picks per game.
 *
 * Phase 1  B1 R1 B2 R2 B3 R3  (three bans each, alternating from blue)
 *          B pick, R pick, R pick, B pick, B pick, R pick
 * Phase 2  R ban, B ban, R ban, B ban
 *          R pick, B pick, B pick, R pick
 *
 * Blue side holds first pick; red side holds the last pick of the game.
 */
const ORDER: { side: Side; action: Action }[] = [
  { side: 'blue', action: 'ban' },
  { side: 'red', action: 'ban' },
  { side: 'blue', action: 'ban' },
  { side: 'red', action: 'ban' },
  { side: 'blue', action: 'ban' },
  { side: 'red', action: 'ban' },
  { side: 'blue', action: 'pick' },
  { side: 'red', action: 'pick' },
  { side: 'red', action: 'pick' },
  { side: 'blue', action: 'pick' },
  { side: 'blue', action: 'pick' },
  { side: 'red', action: 'pick' },
  { side: 'red', action: 'ban' },
  { side: 'blue', action: 'ban' },
  { side: 'red', action: 'ban' },
  { side: 'blue', action: 'ban' },
  { side: 'red', action: 'pick' },
  { side: 'blue', action: 'pick' },
  { side: 'blue', action: 'pick' },
  { side: 'red', action: 'pick' },
];

export const DRAFT_ORDER: DraftStep[] = ORDER.map((step, index) => ({
  ...step,
  index,
  phase: index < 12 ? 1 : 2,
}));

export const TOTAL_STEPS = DRAFT_ORDER.length;

export function createDraft(fearless: FearlessMode = 'picks', locked: string[] = []): DraftState {
  return { fearless, locked: [...new Set(locked)], entries: [] };
}

/** The slot the coach is filling right now, or null when the draft is complete. */
export function currentStep(state: DraftState): DraftStep | null {
  return DRAFT_ORDER[state.entries.length] ?? null;
}

/** Champions already used in this game (bans and picks). */
export function usedThisGame(state: DraftState): string[] {
  return state.entries.map((entry) => entry.champion);
}

/** Every champion a coach cannot select right now. */
export function unavailableChampions(state: DraftState): Set<string> {
  return new Set([...state.locked, ...usedThisGame(state)]);
}

export function isAvailable(state: DraftState, champion: string): boolean {
  return !unavailableChampions(state).has(champion);
}

export class DraftError extends Error {}

/**
 * Place a champion in the current slot.
 *
 * Fearless Draft is enforced here rather than in the UI: a champion picked in
 * an earlier game of the series can never be picked again, so a series that
 * runs to game five starts with roughly half the pool already gone.
 */
export function placeChampion(state: DraftState, champion: string): DraftState {
  const step = currentStep(state);
  if (!step) throw new DraftError('The draft is already complete.');
  if (state.locked.includes(champion)) {
    throw new DraftError(`${champion} is locked out for this game by Fearless Draft.`);
  }
  if (usedThisGame(state).includes(champion)) {
    throw new DraftError(`${champion} has already been banned or picked in this game.`);
  }
  const entry: DraftEntry = {
    step: step.index,
    side: step.side,
    action: step.action,
    champion,
  };
  return { ...state, entries: [...state.entries, entry] };
}

export function undo(state: DraftState): DraftState {
  if (state.entries.length === 0) return state;
  return { ...state, entries: state.entries.slice(0, -1) };
}

export function resetGame(state: DraftState): DraftState {
  return { ...state, entries: [] };
}

export function isComplete(state: DraftState): boolean {
  return state.entries.length >= TOTAL_STEPS;
}

export function bans(state: DraftState, side: Side): DraftEntry[] {
  return state.entries.filter((e) => e.action === 'ban' && e.side === side);
}

export function picks(state: DraftState, side: Side): DraftEntry[] {
  return state.entries.filter((e) => e.action === 'pick' && e.side === side);
}

/**
 * Champions removed from the pool for every game after the current one.
 * `picks` is the standard Fearless rule (picked champions only); some leagues
 * and scrim blocks also carry bans, which is the stricter mode.
 */
export function carryOver(state: DraftState, mode: FearlessMode = state.fearless): string[] {
  if (mode === 'off') return [];
  const source = mode === 'picks-and-bans' ? state.entries : state.entries.filter((e) => e.action === 'pick');
  return [...new Set(source.map((e) => e.champion))];
}

/** Locked champions for game N, derived from the games already played. */
export function lockoutsForGame(games: SeriesGame[], gameNumber: number, mode: FearlessMode): string[] {
  if (mode === 'off') return [];
  const previous = games.filter((g) => g.gameNumber < gameNumber);
  const all = previous.flatMap((g) => carryOver(g.state, mode));
  return [...new Set(all)];
}

/**
 * How many champions are still legally pickable at the start of game N.
 * Each game removes up to 10 picked champions in Fearless; this is the number
 * coaches actually plan around when a series reaches game three or five.
 */
export function poolAtGameStart(poolSize: number, games: SeriesGame[], gameNumber: number, mode: FearlessMode): number {
  return poolSize - lockoutsForGame(games, gameNumber, mode).length;
}

/** The champion pool after the current game's bans and Fearless lockouts. */
export function availablePool(pool: Champion[], state: DraftState): Champion[] {
  const gone = unavailableChampions(state);
  return pool.filter((champion) => !gone.has(champion.name));
}
