import type { DraftState, Side } from './types';

/**
 * A champion-presence win-probability model.
 *
 * Trained offline by scripts/train-model.mjs with L2-regularised logistic
 * regression on blue-side wins. The only features are "which champions are on
 * blue" and "which champions are on red", so the model is deliberately simple:
 * it can be explained to a coach in one sentence and it cannot invent a
 * tendency that is not in the data. Bans are excluded because they only remove
 * options; they do not appear on the Rift.
 */
export interface WinModel {
  intercept: number;
  /** Coefficient on the Elo difference between the two teams. */
  eloWeight?: number;
  weights: Record<string, number>;
  metrics: {
    games: number;
    auc: number;
    logLoss: number;
    accuracy: number;
    holdoutGames?: number;
  };
  patchRange?: string;
  trainedAt?: string;
  source?: string;
  teamElo?: Record<string, number>;
}

export interface Matchup {
  blueTeam: string;
  redTeam: string;
}

export const EMPTY_MODEL: WinModel = {
  intercept: 0,
  weights: {},
  metrics: { games: 0, auc: 0.5, logLoss: 0.693, accuracy: 0.5 },
};

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

function pickChampions(state: DraftState, side: Side): string[] {
  return state.entries.filter((e) => e.action === 'pick' && e.side === side).map((e) => e.champion);
}

/** Elo difference term, in the same units the model was trained on. */
export function eloTerm(model: WinModel, matchup?: Matchup): number {
  if (!matchup || !model.teamElo || !model.eloWeight) return 0;
  const blue = model.teamElo[matchup.blueTeam] ?? 1500;
  const red = model.teamElo[matchup.redTeam] ?? 1500;
  return model.eloWeight * ((blue - red) / 400);
}

/** Log-odds contribution of the draft so far, from blue's point of view. */
export function logOdds(state: DraftState, model: WinModel, matchup?: Matchup): number {
  const blue = pickChampions(state, 'blue').reduce((sum, champion) => sum + (model.weights[champion] ?? 0), 0);
  const red = pickChampions(state, 'red').reduce((sum, champion) => sum + (model.weights[champion] ?? 0), 0);
  return model.intercept + eloTerm(model, matchup) + blue - red;
}

/** Probability that blue side wins, given the teams and the picks placed so far. */
export function winProbability(state: DraftState, model: WinModel, matchup?: Matchup): number {
  return sigmoid(logOdds(state, model, matchup));
}

/** Probability from one team's point of view. */
export function winProbabilityFor(state: DraftState, model: WinModel, side: Side, matchup?: Matchup): number {
  const p = winProbability(state, model, matchup);
  return side === 'blue' ? p : 1 - p;
}

/** How much a champion would move the needle for `side`, in percentage points. */
export function championImpact(state: DraftState, champion: string, model: WinModel, side: Side, matchup?: Matchup): number {
  const before = winProbabilityFor(state, model, side, matchup);
  const weight = model.weights[champion] ?? 0;
  const odds = logOdds(state, model, matchup);
  const after = sigmoid(side === 'blue' ? odds + weight : odds - weight);
  const afterForSide = side === 'blue' ? after : 1 - after;
  return (afterForSide - before) * 100;
}

/**
 * A rough 95% band around the model's probability, widened when the model was
 * trained on few games. Shown in the UI so a coach never reads 62% as a fact.
 */
export function probabilityBand(model: WinModel, p: number): { low: number; high: number } {
  const games = model.metrics.games || 1;
  const standardError = Math.sqrt((p * (1 - p)) / Math.max(games, 1));
  const width = 1.96 * standardError * 100;
  return {
    low: Math.max(0, p - width / 100),
    high: Math.min(1, p + width / 100),
  };
}

/** Champions the model likes most, for the data page and sanity checks. */
export function strongestChampions(model: WinModel, limit = 12): { champion: string; weight: number }[] {
  return Object.entries(model.weights)
    .map(([champion, weight]) => ({ champion, weight }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit);
}

export function weakestChampions(model: WinModel, limit = 12): { champion: string; weight: number }[] {
  return Object.entries(model.weights)
    .map(([champion, weight]) => ({ champion, weight }))
    .sort((a, b) => a.weight - b.weight)
    .slice(0, limit);
}
