import { describe, expect, it } from 'vitest';
import {
  DRAFT_ORDER,
  TOTAL_STEPS,
  carryOver,
  createDraft,
  currentStep,
  isComplete,
  lockoutsForGame,
  placeChampion,
  poolAtGameStart,
  undo,
  unavailableChampions,
} from './draft';
import type { SeriesGame } from './types';

function playOut(champions: string[]) {
  let state = createDraft('picks');
  for (const champion of champions) state = placeChampion(state, champion);
  return state;
}

describe('draft order', () => {
  it('is a 20-step professional draft: 10 bans and 10 picks', () => {
    expect(DRAFT_ORDER).toHaveLength(TOTAL_STEPS);
    expect(DRAFT_ORDER.filter((step) => step.action === 'ban')).toHaveLength(10);
    expect(DRAFT_ORDER.filter((step) => step.action === 'pick')).toHaveLength(10);
    expect(DRAFT_ORDER[0]).toMatchObject({ side: 'blue', action: 'ban', phase: 1 });
    expect(DRAFT_ORDER[6]).toMatchObject({ side: 'blue', action: 'pick' });
    expect(DRAFT_ORDER[19]).toMatchObject({ side: 'red', action: 'pick', phase: 2 });
  });

  it('gives blue five bans and five picks, and red the same', () => {
    expect(DRAFT_ORDER.filter((step) => step.side === 'blue' && step.action === 'ban')).toHaveLength(5);
    expect(DRAFT_ORDER.filter((step) => step.side === 'red' && step.action === 'pick')).toHaveLength(5);
  });
});

describe('placing champions', () => {
  it('advances the slot and refuses duplicates inside a game', () => {
    let state = createDraft('off');
    state = placeChampion(state, 'Ahri');
    expect(currentStep(state)?.index).toBe(1);
    expect(() => placeChampion(state, 'Ahri')).toThrow(/already been banned or picked/);
  });

  it('refuses a champion locked by Fearless Draft', () => {
    const state = createDraft('picks', ['Ahri']);
    expect(() => placeChampion(state, 'Ahri')).toThrow(/locked out/);
  });

  it('undo removes the last entry and frees the champion', () => {
    let state = placeChampion(createDraft('off'), 'Jinx');
    expect(unavailableChampions(state).has('Jinx')).toBe(true);
    state = undo(state);
    expect(unavailableChampions(state).has('Jinx')).toBe(false);
  });

  it('reports completion after 20 slots', () => {
    const champions = Array.from({ length: TOTAL_STEPS }, (_, index) => `Champion ${index}`);
    const state = playOut(champions);
    expect(isComplete(state)).toBe(true);
    expect(currentStep(state)).toBeNull();
  });
});

describe('fearless rules', () => {
  // A minimal series game whose state holds only the picks we care about.
  const game = (gameNumber: number, picks: string[]): SeriesGame => ({
    gameNumber,
    ourSide: 'blue',
    winner: null,
    state: {
      fearless: 'picks',
      locked: [],
      entries: picks.map((champion, index) => ({ step: index, side: 'blue', action: 'pick', champion })),
    },
  });

  it('carries only picks, not bans, in the standard Fearless rule', () => {
    let state = createDraft('picks');
    for (let i = 0; i < 7; i += 1) state = placeChampion(state, `Champion ${i}`);
    // Slots 0-5 are bans, slot 6 is the first pick.
    const carried = carryOver(state, 'picks');
    expect(carried).toHaveLength(1);
    expect(carried[0]).toBe('Champion 6');
    expect(carryOver(state, 'picks-and-bans')).toHaveLength(7);
    expect(carryOver(state, 'off')).toHaveLength(0);
  });

  it('locks every pick from earlier games, so the pool shrinks each game', () => {
    const games = [game(1, ['A', 'B', 'C', 'D', 'E']), game(2, ['F', 'G', 'H', 'I', 'J'])];
    const locked = lockoutsForGame(games, 3, 'picks');
    expect(locked).toEqual(expect.arrayContaining(['A', 'F', 'J']));
    expect(locked).toHaveLength(10);
    expect(poolAtGameStart(173, games, 3, 'picks')).toBe(163);
    expect(poolAtGameStart(173, games, 3, 'off')).toBe(173);
  });
});
