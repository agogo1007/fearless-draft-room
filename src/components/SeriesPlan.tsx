import { lockoutsForGame, picks } from '../engine/draft';
import { winProbability, type WinModel } from '../engine/model';
import {
  gameIsDrafted,
  seriesMatchup,
  seriesScore,
  seriesToCSV,
  seriesToJSON,
  seriesToMarkdown,
  type Series,
} from '../engine/series';
import type { Side } from '../engine/types';

interface Props {
  series: Series;
  model: WinModel;
  championCount: number;
  opponentNotes: string;
  onNotes: (value: string) => void;
}

function download(filename: string, content: string, type = 'text/plain') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function SeriesPlan({ series, model, championCount, opponentNotes, onNotes }: Props) {
  const score = seriesScore(series);
  const safeName = (text: string) => text.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="panel">
        <div className="team-head">
          <h2 style={{ margin: 0 }}>
            Series plan — {series.ourTeam} vs {series.opponent || 'TBD'}
          </h2>
          <span className="note">
            Bo{series.bestOf} · score {score.ourWins}–{score.theirWins} · {series.games.length} game
            {series.games.length === 1 ? '' : 's'} drafted
          </span>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          <button
            className="btn primary"
            onClick={() => download(`${safeName(series.ourTeam)}-vs-${safeName(series.opponent)}-plan.md`, seriesToMarkdown(series, model, { opponentNotes }), 'text/markdown')}
          >
            Download coach one-pager (.md)
          </button>
          <button
            className="btn"
            onClick={() => download(`${safeName(series.ourTeam)}-vs-${safeName(series.opponent)}-drafts.csv`, seriesToCSV(series, model), 'text/csv')}
          >
            Download drafts (.csv)
          </button>
          <button
            className="btn"
            onClick={() =>
              download(
                `${safeName(series.ourTeam)}-vs-${safeName(series.opponent)}-series.json`,
                seriesToJSON(series, { model: { metrics: model.metrics, patchRange: model.patchRange } }),
                'application/json',
              )
            }
          >
            Download series (.json)
          </button>
        </div>
        <p className="note" style={{ marginTop: 10 }}>
          The CSV is the spreadsheet a coach already keeps, minus the copy-paste. The Markdown one-pager is what goes on the
          stage monitor.
        </p>
      </section>

      <section className="panel">
        <h2>Fearless pool burn-down</h2>
        <div className="list">
          {series.games.map((game) => {
            const locked = lockoutsForGame(series.games, game.gameNumber, series.fearless);
            const remaining = championCount - locked.length;
            return (
              <div className="list-row" key={game.gameNumber}>
                <span className="name">Game {game.gameNumber}</span>
                <div className="mini-bar grow">
                  <span style={{ width: `${(remaining / Math.max(championCount, 1)) * 100}%` }} />
                </div>
                <span className="num">
                  {remaining} of {championCount} available · {locked.length} locked
                </span>
              </div>
            );
          })}
        </div>
        <p className="note" style={{ marginTop: 8 }}>
          In Fearless, every pick from an earlier game is gone. This is the number that decides whether a game-5 comfort pick
          still exists.
        </p>
      </section>

      <div className="two-col">
        {series.games.map((game) => {
          const theirSide: Side = game.ourSide === 'blue' ? 'red' : 'blue';
          const probability = gameIsDrafted(game) ? winProbability(game.state, model, seriesMatchup(series, game)) : null;
          return (
            <section className="panel game-card" key={game.gameNumber}>
              <header>
                <strong>Game {game.gameNumber}</strong>
                <span className={`pill ${game.winner ? (game.winner === game.ourSide ? 'good' : 'red') : ''}`}>
                  {game.winner ? (game.winner === game.ourSide ? 'win' : 'loss') : 'unplayed'}
                </span>
              </header>
              <div className="kv">
                <div>
                  <span className="k">Our side</span>
                  <span>{game.ourSide}</span>
                </div>
                <div>
                  <span className="k">Our bans</span>
                  <span>{game.state.entries.filter((e) => e.action === 'ban' && e.side === game.ourSide).map((e) => e.champion).join(', ') || '—'}</span>
                </div>
                <div>
                  <span className="k">Their bans</span>
                  <span>{game.state.entries.filter((e) => e.action === 'ban' && e.side === theirSide).map((e) => e.champion).join(', ') || '—'}</span>
                </div>
                <div>
                  <span className="k">Our picks</span>
                  <span>{picks(game.state, game.ourSide).map((e) => e.champion).join(', ') || '—'}</span>
                </div>
                <div>
                  <span className="k">Their picks</span>
                  <span>{picks(game.state, theirSide).map((e) => e.champion).join(', ') || '—'}</span>
                </div>
                <div>
                  <span className="k">Model</span>
                  <span>{probability === null ? 'draft not complete' : `blue ${(probability * 100).toFixed(1)}%`}</span>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section className="panel">
        <h2>Opponent notes</h2>
        <textarea
          value={opponentNotes}
          onChange={(event) => onNotes(event.target.value)}
          placeholder="What the scouting report does not capture: player comfort, first-blood setups, level-1 plans…"
          style={{
            width: '100%',
            minHeight: 110,
            background: 'var(--panel-2)',
            color: 'var(--text)',
            border: '1px solid var(--line)',
            borderRadius: 10,
            padding: 12,
            font: 'inherit',
            resize: 'vertical',
          }}
        />
        <p className="note" style={{ marginTop: 8 }}>
          Notes are included in the Markdown one-pager download.
        </p>
      </section>
    </div>
  );
}
