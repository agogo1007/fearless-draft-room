import { describe, expect, it } from 'vitest';
import { buildTeamReport, headToHead, listTeams, wilson } from './analysis';
import type { GameRecord } from './types';

const game = (overrides: Partial<GameRecord>): GameRecord => ({
  id: Math.random().toString(36).slice(2),
  date: '2026-01-01 12:00:00',
  patch: '26.1',
  league: 'LCS',
  gameNumber: 1,
  blueTeam: 'Cloud9',
  redTeam: 'Team Liquid',
  winner: 'blue',
  bluePicks: [
    { champion: 'Jinx', role: 'Bot' },
    { champion: 'Rell', role: 'Support' },
  ],
  redPicks: [{ champion: 'Ahri', role: 'Mid' }],
  blueBans: ['Orianna'],
  redBans: [],
  ...overrides,
});

describe('wilson interval', () => {
  it('is wide for tiny samples and tight for large ones', () => {
    const tiny = wilson(3, 4);
    const large = wilson(300, 400);
    expect(tiny.high - tiny.low).toBeGreaterThan(large.high - large.low);
    expect(large.low).toBeGreaterThan(0.7);
    expect(large.high).toBeLessThan(0.8);
  });

  it('handles an empty sample without dividing by zero', () => {
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
  });
});

describe('buildTeamReport', () => {
  const games: GameRecord[] = [
    game({ gameNumber: 1, winner: 'blue' }),
    game({ gameNumber: 2, winner: 'red', blueTeam: 'Team Liquid', redTeam: 'Cloud9' }),
    game({
      gameNumber: 3,
      winner: 'blue',
      bluePicks: [
        { champion: 'Sejuani', role: 'Jungle' },
        { champion: 'Jinx', role: 'Bot' },
      ],
    }),
  ];

  it('counts games from both sides of the map', () => {
    const report = buildTeamReport(games, 'Cloud9');
    expect(report.games).toBe(3);
    expect(report.sideGames).toEqual({ blue: 2, red: 1 });
    expect(report.wins).toBe(3);
  });

  it('separates pick rate from presence and reports sample size', () => {
    const report = buildTeamReport(games, 'Cloud9');
    const jinx = report.picks.find((stat) => stat.champion === 'Jinx');
    expect(jinx?.picks).toBe(2);
    expect(jinx?.pickRate).toBeCloseTo(2 / 3);
    expect(jinx?.gamesPicked).toBe(2);
    expect(jinx?.winRateWhenPicked).toBeCloseTo(1);
  });

  it('tracks which champions only appear after Fearless starts removing picks', () => {
    const report = buildTeamReport(games, 'Cloud9');
    expect(report.fearlessShift.earlyGames).toBe(2);
    expect(report.fearlessShift.lateGames).toBe(1);
    const sejuani = report.fearlessShift.championsThatAppear.find((entry) => entry.champion === 'Sejuani');
    expect(sejuani?.lateCount).toBe(1);
    expect(sejuani?.earlyCount).toBe(0);
  });

  it('builds role pools from the roles in the data', () => {
    const report = buildTeamReport(games, 'Cloud9');
    expect(report.rolePool.Bot?.[0].champion).toBe('Jinx');
    expect(report.rolePool.Jungle?.[0].champion).toBe('Sejuani');
  });
});

describe('head to head and team list', () => {
  const games = [game({}), game({ blueTeam: 'Team Liquid', redTeam: 'Cloud9', winner: 'red' })];

  it('counts wins for each side of the head-to-head', () => {
    const h2h = headToHead(games, 'Cloud9', 'Team Liquid');
    expect(h2h.games).toBe(2);
    expect(h2h.teamAWins).toBe(2);
  });

  it('lists teams by number of games', () => {
    expect(listTeams(games)).toEqual(expect.arrayContaining(['Cloud9', 'Team Liquid']));
  });
});
