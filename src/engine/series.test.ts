import { describe, expect, it } from 'vitest';
import { addGame, emptySeries, seriesScore, seriesToCSV, updateGame } from './series';
import { placeChampion, TOTAL_STEPS } from './draft';
import { EMPTY_MODEL } from './model';

describe('series engine', () => {
  it('addGame carries Fearless lockouts from earlier games', () => {
    let series = emptySeries('Cloud9', 'Team Liquid', 'picks');
    series = addGame(series, 'blue');
    
    // Play out first game with some picks
    // Slots 0-5 are bans, 6 is the first pick.
    let game1 = series.games[0];
    for (let i = 0; i < 6; i++) {
      game1.state = placeChampion(game1.state, `Ban ${i}`);
    }
    game1.state = placeChampion(game1.state, 'Jinx'); // First pick (slot 6)
    
    series = updateGame(series, 1, { state: game1.state });
    
    // Add second game
    series = addGame(series, 'red');
    expect(series.games[1].state.locked).toContain('Jinx');
    expect(series.games[1].state.locked).not.toContain('Ban 0');
  });

  it('seriesScore counts wins per side correctly', () => {
    let series = emptySeries('Cloud9', 'Team Liquid');
    series = addGame(series, 'blue'); // Game 1, C9 is blue
    series = addGame(series, 'red');  // Game 2, C9 is red
    series = addGame(series, 'blue'); // Game 3, C9 is blue
    
    // ourSide is C9's side.
    // game.winner is the side ('blue' or 'red') that won the game.
    series = updateGame(series, 1, { winner: 'blue' }); // C9 is blue, blue won -> C9 win
    series = updateGame(series, 2, { winner: 'blue' }); // C9 is red, blue won -> TL win
    series = updateGame(series, 3, { winner: 'blue' }); // C9 is blue, blue won -> C9 win
    
    const score = seriesScore(series);
    expect(score.ourWins).toBe(2);
    expect(score.theirWins).toBe(1);
  });

  it('seriesToCSV emits one row per game with model probability', () => {
    let series = emptySeries('Cloud9', 'Team Liquid');
    series = addGame(series, 'blue');
    
    // Draft a full game to have a probability
    let game1 = series.games[0];
    for (let i = 0; i < TOTAL_STEPS; i++) {
      game1.state = placeChampion(game1.state, `Champ ${i}`);
    }
    series = updateGame(series, 1, { state: game1.state, winner: 'blue' });
    
    // Add an incomplete game
    series = addGame(series, 'red');
    
    const csv = seriesToCSV(series, EMPTY_MODEL);
    const lines = csv.split('\n').filter(line => line.trim() !== '');
    
    expect(lines).toHaveLength(3); // Header + 2 games
    expect(lines[0]).toBe('game,our_side,our_bans,their_bans,our_picks,their_picks,result,model_blue_win_probability,fearless_locked_champions');
    
    const row1 = lines[1].split(',');
    expect(row1[0]).toBe('1');
    expect(row1[1]).toBe('blue');
    expect(row1[6]).toBe('win');
    expect(row1[7]).toBe('50.0'); // EMPTY_MODEL gives 0.5 probability (50.0%)
    
    const row2 = lines[2].split(',');
    expect(row2[0]).toBe('2');
    expect(row2[1]).toBe('red');
    expect(row2[6]).toBe('unplayed');
    expect(row2[7]).toBe(''); // No probability for incomplete draft
  });
});
