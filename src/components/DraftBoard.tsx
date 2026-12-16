import { useMemo, useState } from 'react';
import type { TeamReport } from '../engine/analysis';
import { currentStep, unavailableChampions, usedThisGame, isComplete, DRAFT_ORDER } from '../engine/draft';
import { probabilityBand, winProbability, winProbabilityFor, type WinModel } from '../engine/model';
import { suggestChampions } from '../engine/recommend';
import { seriesMatchup, type Series } from '../engine/series';
import type { Champion, SeriesGame, Side } from '../engine/types';

interface Props {
  series: Series;
  game: SeriesGame;
  champions: Champion[];
  championRoles: Record<string, string[]>;
  model: WinModel;
  opponentReport: TeamReport | null;
  onPlace: (champion: string) => void;
  onUndo: () => void;
  onReset: () => void;
  onResult: (winner: Side | null) => void;
  onNextGame: () => void;
  onSide: (side: Side) => void;
}

const ROLES = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'];

export default function DraftBoard({
  series,
  game,
  champions,
  championRoles,
  model,
  opponentReport,
  onPlace,
  onUndo,
  onReset,
  onResult,
  onNextGame,
  onSide,
}: Props) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('All');
  const [onlyRecommended, setOnlyRecommended] = useState(false);

  const state = game.state;
  const step = currentStep(state);
  const locked = unavailableChampions(state);
  const complete = isComplete(state);
  const matchup = seriesMatchup(series, game);
  const blueWin = winProbability(state, model, matchup);
  const ourWin = winProbabilityFor(state, model, game.ourSide, matchup);
  const band = probabilityBand(model, blueWin);
  const theirSide: Side = game.ourSide === 'blue' ? 'red' : 'blue';

  const pool = useMemo(() => champions.map((champion) => champion.name), [champions]);

  const suggestions = useMemo(
    () =>
      suggestChampions({
        state,
        ourSide: step?.side ?? game.ourSide,
        model,
        opponentReport,
        pool: pool.filter((champion) => !locked.has(champion)),
        matchup,
        limit: 6,
      }),
    [state, step, game.ourSide, model, opponentReport, pool, matchup],
  );

  const recommendedNames = new Set(suggestions.map((s) => s.champion));

  const visible = champions
    .filter((champion) => {
      if (query && !champion.name.toLowerCase().includes(query.toLowerCase())) return false;
      if (role !== 'All') {
        const roles = championRoles[champion.name] ?? [];
        if (!roles.includes(role)) return false;
      }
      if (onlyRecommended && !recommendedNames.has(champion.name)) return false;
      return true;
    })
    .slice(0, 220);

  const bansFor = (side: Side) => state.entries.filter((e) => e.action === 'ban' && e.side === side);
  const picksFor = (side: Side) => state.entries.filter((e) => e.action === 'pick' && e.side === side);
  const activeSide = step?.side;

  const teamLabel = (side: Side) => (side === game.ourSide ? `${series.ourTeam} (us)` : series.opponent);

  return (
    <div>
      <div className="grid-draft">
        {(['blue', 'red'] as Side[]).map((side) => (
          <section className="panel" key={side}>
            <div className="team-head">
              <span className={`team-name ${side}`}>{teamLabel(side)}</span>
              <span className="side-tag">
                {side} side
                {side === game.ourSide ? (
                  <button className="btn" style={{ marginLeft: 8, padding: '2px 8px', fontSize: 11 }} onClick={() => onSide(side === 'blue' ? 'red' : 'blue')}>
                    switch
                  </button>
                ) : null}
              </span>
            </div>

            <p className="label">Bans</p>
            <div className="slot-row">
              {Array.from({ length: 5 }).map((_, index) => {
                const ban = bansFor(side)[index];
                const isActive =
                  !ban && activeSide === side && step?.action === 'ban' && bansFor(side).length === index;
                return (
                  <div key={index} className={`slot ban ${ban ? 'filled' : ''} ${isActive ? 'active' : ''}`}>
                    {ban ? ban.champion : '—'}
                  </div>
                );
              })}
            </div>

            <p className="label">Picks</p>
            <div className="slot-row">
              {Array.from({ length: 5 }).map((_, index) => {
                const pick = picksFor(side)[index];
                const isActive =
                  !pick && activeSide === side && step?.action === 'pick' && picksFor(side).length === index;
                return (
                  <div key={index} className={`slot pick ${pick ? 'filled' : ''} ${isActive ? 'active' : ''}`}>
                    {pick ? pick.champion : '—'}
                  </div>
                );
              })}
            </div>

            {side === game.ourSide ? (
              <div className="actions">
                <button className="btn" onClick={onUndo} disabled={state.entries.length === 0}>
                  Undo
                </button>
                <button className="btn danger" onClick={onReset} disabled={state.entries.length === 0}>
                  Clear game
                </button>
              </div>
            ) : null}
          </section>
        ))}

        <section className="panel">
          <div className="clock">
            {complete ? (
              <>
                <div className="step">Draft complete</div>
                <div className="action">Series game {game.gameNumber}</div>
                <div className="actions">
                  <button className="btn" onClick={() => onResult(game.ourSide)}>
                    We won it
                  </button>
                  <button className="btn" onClick={() => onResult(theirSide)}>
                    We lost it
                  </button>
                  <button className="btn primary" onClick={onNextGame} disabled={series.games.length >= series.bestOf}>
                    Next game →
                  </button>
                </div>
                {game.winner ? (
                  <p className="note" style={{ marginTop: 8 }}>
                    Result recorded: {game.winner === game.ourSide ? 'win' : 'loss'}
                  </p>
                ) : null}
              </>
            ) : (
              <>
                <div className="step">
                  Step {state.entries.length + 1} of {DRAFT_ORDER.length} · phase {step?.phase}
                </div>
                <div className="action">
                  <span className={step?.side}>{step?.side === 'blue' ? 'Blue' : 'Red'}</span>{' '}
                  {step?.action === 'ban' ? 'to ban' : 'to pick'}
                  {step?.side === game.ourSide ? ' — us' : ' — them'}
                </div>
                <p className="note">
                  {pool.length - locked.size} champions available · {state.locked.length} locked by Fearless ·{' '}
                  {usedThisGame(state).length} used this game
                </p>
              </>
            )}
          </div>

          <div className="winbar">
            <p className="label">Draft model — win chance</p>
            <div className="winbar-track" title={`Blue ${(blueWin * 100).toFixed(1)}% / Red ${(100 - blueWin * 100).toFixed(1)}%`}>
              <div className="winbar-blue" style={{ width: `${blueWin * 100}%` }} />
            </div>
            <div className="winbar-labels">
              <span>
                Blue {(blueWin * 100).toFixed(1)}% <span className="note">(95% band {(band.low * 100).toFixed(0)}–{(band.high * 100).toFixed(0)}%)</span>
              </span>
              <span>Red {((1 - blueWin) * 100).toFixed(1)}%</span>
            </div>
            <p className="note" style={{ marginTop: 8 }}>
              <span className="big-number">{(ourWin * 100).toFixed(1)}%</span> for us, {game.ourSide} side · model trained on{' '}
              {model.metrics.games} pro games, CV AUC {model.metrics.auc}
            </p>
          </div>

          <div className="suggestions">
            <p className="label" style={{ marginTop: 6 }}>
              {step?.action === 'ban' ? 'Ban candidates' : 'Pick candidates'} — model impact + opponent tendency
            </p>
            {complete ? <p className="note">Draft complete. Suggestions return on the next game.</p> : null}
            {!complete &&
              suggestions.map((suggestion, index) => (
                <div className="suggestion" key={suggestion.champion}>
                  <span className="rank">{index + 1}</span>
                  <div>
                    <div className="champ">{suggestion.champion}</div>
                    <div className="why">{suggestion.reasons.join(' · ')}</div>
                  </div>
                  <span className="score">{suggestion.score.toFixed(2)}</span>
                </div>
              ))}
          </div>
        </section>
      </div>

      <section className="panel picker">
        <div className="picker-head">
          <input
            type="search"
            placeholder="Search champion…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            style={{ minWidth: 220 }}
          />
          <div className="chips">
            {['All', ...ROLES].map((option) => (
              <button key={option} className={`chip ${role === option ? 'active' : ''}`} onClick={() => setRole(option)}>
                {option}
              </button>
            ))}
          </div>
          <button className={`chip ${onlyRecommended ? 'active' : ''}`} onClick={() => setOnlyRecommended((v) => !v)}>
            Recommended only
          </button>
          <span className="note" style={{ marginLeft: 'auto' }}>
            Click a champion to place it in the slot on the clock
          </span>
        </div>
        <div className="champion-grid">
          {visible.map((champion) => {
            const isLocked = locked.has(champion.name);
            const roles = championRoles[champion.name] ?? [];
            return (
              <button
                key={champion.id}
                className="champion"
                disabled={isLocked || complete}
                title={
                  state.locked.includes(champion.name)
                    ? 'Locked by Fearless Draft (picked in an earlier game)'
                    : usedThisGame(state).includes(champion.name)
                      ? 'Already banned or picked this game'
                      : roles.join(', ')
                }
                onClick={() => onPlace(champion.name)}
              >
                <span>{champion.name}</span>
                <span className="role">{roles.slice(0, 2).join(' / ') || champion.tags.join(' / ')}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
