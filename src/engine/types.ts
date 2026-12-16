/** Core domain types for the Fearless Draft Room. */

export type Side = 'blue' | 'red';
export type Role = 'Top' | 'Jungle' | 'Mid' | 'Bot' | 'Support';
export type Action = 'ban' | 'pick';

/** A champion in the pool, sourced from Riot Data Dragon. */
export interface Champion {
  id: string;
  name: string;
  tags: string[];
}

/** One champion selected by a team inside a recorded game. */
export interface PickEntry {
  champion: string;
  role: Role | 'Unknown';
  player?: string;
}

/** One professional game (a single draft + result). */
export interface GameRecord {
  id: string;
  date: string;
  patch?: string;
  league?: string;
  tournament?: string;
  gameNumber?: number;
  blueTeam: string;
  redTeam: string;
  winner: Side | null;
  bluePicks: PickEntry[];
  redPicks: PickEntry[];
  blueBans: string[];
  redBans: string[];
}

export interface DatasetMeta {
  source: string;
  sourceUrl?: string;
  retrievedAt: string;
  patchRange?: string;
  notes?: string;
  synthetic?: boolean;
  gameCount: number;
  teamCount?: number;
}

export interface Dataset {
  meta: DatasetMeta;
  teams: string[];
  games: GameRecord[];
}

/** One slot in the professional draft order. */
export interface DraftStep {
  index: number;
  side: Side;
  action: Action;
  phase: 1 | 2;
}

export interface DraftEntry {
  step: number;
  side: Side;
  action: Action;
  champion: string;
}

export type FearlessMode = 'off' | 'picks' | 'picks-and-bans';

export interface DraftState {
  fearless: FearlessMode;
  /** Champions unavailable because of Fearless carry-over from earlier games. */
  locked: string[];
  entries: DraftEntry[];
}

/** A completed or in-progress game inside a series. */
export interface SeriesGame {
  gameNumber: number;
  /** The side our team plays in this game. */
  ourSide: Side;
  state: DraftState;
  winner: Side | null;
}
