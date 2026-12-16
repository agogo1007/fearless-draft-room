import { describe, expect, it } from 'vitest';
import { createDraft, placeChampion } from './draft';
import { championImpact, logOdds, probabilityBand, winProbability, winProbabilityFor, type WinModel } from './model';
import { suggestChampions } from './recommend';
import { buildTeamReport } from './analysis';
import type { GameRecord } from './types';

const model: WinModel = {
  intercept: 0,
  eloWeight: 2,
  weights: { Jinx: 0.4, Orianna: 0.3, Ahri: -0.2 },
  metrics: { games: 400, auc: 0.62, logLoss: 0.67, accuracy: 0.63 },
  teamElo: { Cloud9: 1550, 'Team Liquid': 1450 },
};

/** Draft up to the first blue pick (step 6) with filler bans. */
function draftToFirstPick() {
  let state = createDraft('off');
  for (const champion of ['A', 'B', 'C', 'D', 'E', 'F']) state = placeChampion(state, champion);
  return state;
}

describe('win probability model', () => {
  it('starts near the team-strength baseline with an empty draft', () => {
    const p = winProbability(createDraft('off'), model, { blueTeam: 'Cloud9', redTeam: 'Team Liquid' });
    expect(p).toBeGreaterThan(0.5);
    expect(p).toBeLessThan(0.95);
  });

  it('moves towards the team that drafted the stronger champion', () => {
    const state = placeChampion(draftToFirstPick(), 'Jinx');
    const before = logOdds(draftToFirstPick(), model);
    const after = logOdds(state, model);
    expect(after).toBeGreaterThan(before);
  });

  it('ignores bans when scoring the board', () => {
    let state = createDraft('off');
    for (const champion of ['Jinx', 'Jinx2', 'X', 'Y', 'Z', 'W']) state = placeChampion(state, champion);
    // Jinx is a ban here, not a pick: the probability must not move.
    const baseline = winProbability(createDraft('off'), model);
    expect(winProbability(state, model)).toBeCloseTo(baseline, 6);
  });

  it('reports impact as a signed percentage for the side that takes the champion', () => {
    const state = draftToFirstPick();
    const blueImpact = championImpact(state, 'Jinx', model, 'blue');
    const redImpact = championImpact(state, 'Jinx', model, 'red');
    // A strong champion helps whoever drafts it.
    expect(blueImpact).toBeGreaterThan(0);
    expect(redImpact).toBeGreaterThan(0);
    // A weak champion hurts the side that spends a pick on it.
    expect(championImpact(state, 'Ahri', model, 'blue')).toBeLessThan(0);
    expect(winProbabilityFor(state, model, 'red')).toBeCloseTo(1 - winProbability(state, model), 6);
  });

  it('widens its error band when the model was trained on little data', () => {
    const small = probabilityBand({ ...model, metrics: { ...model.metrics, games: 10 } }, 0.6);
    const large = probabilityBand({ ...model, metrics: { ...model.metrics, games: 5000 } }, 0.6);
    expect(small.high - small.low).toBeGreaterThan(large.high - large.low);
  });
});

describe('recommendations', () => {
  const games: GameRecord[] = [
    {
      id: '1',
      date: '2026-02-01',
      patch: '26.2',
      gameNumber: 1,
      blueTeam: 'Cloud9',
      redTeam: 'Team Liquid',
      winner: 'blue',
      bluePicks: [{ champion: 'Jinx', role: 'Bot' }],
      redPicks: [{ champion: 'Orianna', role: 'Mid' }],
      blueBans: [],
      redBans: [],
    },
  ];
  const report = buildTeamReport(games, 'Team Liquid');

  it('ranks the strongest legal champion first', () => {
    const state = draftToFirstPick();
    const suggestions = suggestChampions({
      state,
      ourSide: 'blue',
      model,
      opponentReport: report,
      pool: ['Jinx', 'Orianna', 'Ahri'],
      matchup: { blueTeam: 'Cloud9', redTeam: 'Team Liquid' },
    });
    expect(suggestions[0].champion).toBe('Jinx');
    expect(suggestions[0].reasons.join(' ')).toMatch(/Model/);
  });

  it('never suggests a champion that is already unavailable', () => {
    const state = placeChampion(draftToFirstPick(), 'Jinx');
    const suggestions = suggestChampions({
      state,
      ourSide: 'red',
      model,
      opponentReport: report,
      pool: ['Orianna', 'Ahri'],
    });
    expect(suggestions.map((s) => s.champion)).not.toContain('Jinx');
  });
});
