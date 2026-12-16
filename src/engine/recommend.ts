import type { ChampionStat, TeamReport } from './analysis';
import { DRAFT_ORDER, currentStep } from './draft';
import { championImpact, type Matchup, type WinModel } from './model';
import type { DraftState, Side } from './types';

export interface Suggestion {
  champion: string;
  score: number;
  /** Model impact of taking/banning it, in percentage points for our side. */
  modelImpact: number;
  opponentPickRate: number;
  opponentBanRate: number;
  opponentWinRateWhenPicked: number | null;
  opponentGamesPicked: number;
  reasons: string[];
}

export interface SuggestInput {
  state: DraftState;
  ourSide: Side;
  model: WinModel;
  opponentReport: TeamReport | null;
  pool: string[];
  matchup?: Matchup;
  limit?: number;
}

const pct = (value: number) => `${Math.round(value * 100)}%`;

/**
 * Rank the legal options for the slot on the clock.
 *
 * Two things decide a pro draft: how strong the champion is in this exact
 * board state (the model), and how much the opponent wants it (their own
 * history). A champion that is merely strong is a good pick; a champion that
 * is strong *and* the opponent's comfort pick is a pick that also denies them,
 * which is what wins Fearless series.
 */
export function suggestChampions(input: SuggestInput): Suggestion[] {
  const { state, ourSide, model, opponentReport, pool, matchup, limit = 6 } = input;
  const opponentSide: Side = ourSide === 'blue' ? 'red' : 'blue';
  const step = currentStep(state) ?? DRAFT_ORDER[DRAFT_ORDER.length - 1];
  const action: 'ban' | 'pick' = step.action;

  const stats = new Map<string, ChampionStat>();
  if (opponentReport) {
    for (const stat of [...opponentReport.picks, ...opponentReport.bans]) stats.set(stat.champion, stat);
  }

  const suggestions: Suggestion[] = pool.map((champion) => {
    const stat = stats.get(champion);
    const opponentPickRate = stat ? stat.pickRate : 0;
    const opponentBanRate = stat ? stat.banRate : 0;
    const opponentWinRateWhenPicked = stat ? stat.winRateWhenPicked : null;
    const opponentGamesPicked = stat ? stat.gamesPicked : 0;

    const ourImpact = championImpact(state, champion, model, ourSide, matchup);
    const theirImpact = championImpact(state, champion, model, opponentSide, matchup);
    const denial = opponentPickRate * 100 * (opponentWinRateWhenPicked ?? 0.5);

    const score =
      action === 'pick'
        ? ourImpact + denial * 0.8
        : theirImpact + denial * 1.1;

    const reasons: string[] = [];
    if (action === 'pick') {
      reasons.push(
        ourImpact >= 0
          ? `Model: +${ourImpact.toFixed(1)} pp to our win chance`
          : `Model: ${ourImpact.toFixed(1)} pp (below-average champion right now)`,
      );
    } else {
      reasons.push(
        theirImpact >= 0
          ? `Removes a ${theirImpact.toFixed(1)} pp edge for them`
          : `They gain little from it (${theirImpact.toFixed(1)} pp)`,
      );
    }
    if (stat && stat.picks > 0) {
      reasons.push(
        `Opponent picks it in ${pct(opponentPickRate)} of games (${stat.picks} of ${opponentReport?.games ?? 0})` +
          (opponentWinRateWhenPicked !== null ? `, wins ${pct(opponentWinRateWhenPicked)} with it` : ''),
      );
    } else if (opponentReport && opponentReport.games > 0) {
      reasons.push('Never picked by this opponent in the sample');
    }
    if (stat && stat.bans > 0) reasons.push(`Opponent bans it themselves in ${pct(opponentBanRate)} of games`);
    if (opponentReport && stat) {
      const late = stat.byGameNumber['3'] ?? 0;
      if (late > 0) reasons.push(`Still in their pool in Fearless game 3+ (${late} pick${late === 1 ? '' : 's'})`);
    }

    return {
      champion,
      score,
      modelImpact: action === 'pick' ? ourImpact : theirImpact,
      opponentPickRate,
      opponentBanRate,
      opponentWinRateWhenPicked,
      opponentGamesPicked,
      reasons,
    };
  });

  return suggestions.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * "How to win" counters for the opponent's most reliable tendencies: for each
 * of their top picks, the model's best available answer in our pool.
 */
export function counterPlan(
  opponentReport: TeamReport | null,
  model: WinModel,
  ourPool: string[],
  roleOf: Record<string, string> = {},
  limit = 3,
): { threat: string; threatRole: string; threatShare: number; threatGames: number; counters: string[] }[] {
  if (!opponentReport) return [];
  const available = new Set(ourPool);
  return opponentReport.picks
    .filter((stat) => stat.picks >= 2)
    .slice(0, limit)
    .map((stat) => {
      // A counter has to be legal in the same role as the threat, otherwise the
      // suggestion is a champion we cannot actually answer with.
      const threatRole = topRole(stat);
      const counters = Object.entries(model.weights)
        .filter(([champion]) => available.has(champion))
        .filter(([champion]) => (roleOf[champion] ?? 'Unknown') === threatRole)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([champion]) => champion);
      const fallback =
        counters.length > 0
          ? counters
          : Object.entries(model.weights)
              .filter(([champion]) => available.has(champion))
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([champion]) => champion);
      return {
        threat: stat.champion,
        threatRole,
        threatShare: stat.pickRate,
        threatGames: stat.picks,
        counters: fallback,
      };
    });
}

function topRole(stat: ChampionStat): string {
  const entries = Object.entries(stat.roles).sort((a, b) => b[1] - a[1]);
  return entries[0]?.[0] ?? 'Unknown';
}
