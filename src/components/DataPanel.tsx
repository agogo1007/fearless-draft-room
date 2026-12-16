import { useRef, useState } from 'react';
import { strongestChampions, weakestChampions, type WinModel } from '../engine/model';
import type { Dataset } from '../engine/types';

interface Props {
  dataset: Dataset;
  model: WinModel;
  championCount: number;
  onImport: (dataset: Dataset) => void;
}

export default function DataPanel({ dataset, model, championCount, onImport }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as Dataset;
      if (!parsed.games || !Array.isArray(parsed.games)) throw new Error('No games array in this file.');
      const valid = parsed.games.filter((game) => game.blueTeam && game.redTeam && game.winner);
      if (valid.length === 0) throw new Error('No games with teams and a winner.');
      onImport({ meta: parsed.meta ?? { source: file.name, retrievedAt: new Date().toISOString(), gameCount: valid.length }, teams: parsed.teams ?? [], games: valid });
      setMessage(`Loaded ${valid.length} games from ${file.name}.`);
    } catch (error) {
      setMessage(`Could not read that file: ${(error as Error).message}`);
    }
  };

  const eloEntries = Object.entries(model.teamElo ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="two-col">
        <section className="panel">
          <h2>Data provenance</h2>
          <div className="kv">
            <div>
              <span className="k">Source</span>
              <span>{dataset.meta.source}</span>
            </div>
            <div>
              <span className="k">Retrieved</span>
              <span>{dataset.meta.retrievedAt?.slice(0, 19).replace('T', ' ')} UTC</span>
            </div>
            <div>
              <span className="k">Games</span>
              <span>{dataset.meta.gameCount ?? dataset.games.length}</span>
            </div>
            <div>
              <span className="k">Teams</span>
              <span>{dataset.teams.length}</span>
            </div>
            <div>
              <span className="k">Patches</span>
              <span>{dataset.meta.patchRange ?? 'n/a'}</span>
            </div>
            <div>
              <span className="k">Champion pool</span>
              <span>{championCount} champions (Riot Data Dragon)</span>
            </div>
          </div>
          <p className="note" style={{ marginTop: 10 }}>
            {dataset.meta.notes ??
              'Professional match data. Champion names and game statistics are Riot Games property; this project is not endorsed by Riot Games.'}
          </p>
        </section>

        <section className="panel">
          <h2>Model card</h2>
          <div className="stats-row">
            <div className="stat">
              <div className="k">Training games</div>
              <div className="v">{model.metrics.games}</div>
              <div className="sub">{(model.metrics as { method?: string }).method ?? 'cross-validated'}</div>
            </div>
            <div className="stat">
              <div className="k">AUC</div>
              <div className="v">{model.metrics.auc}</div>
              <div className="sub">0.5 = coin flip</div>
            </div>
            <div className="stat">
              <div className="k">Log loss</div>
              <div className="v">{model.metrics.logLoss}</div>
              <div className="sub">accuracy {model.metrics.accuracy}</div>
            </div>
          </div>
          <p className="note">
            Logistic regression on champion presence plus a team-strength (Elo) term. Champion presence alone scores below
            chance on this sample; team strength carries most of the signal, so the model is honest about what it knows: it
            compares drafts between two known teams, it does not rank champions in a vacuum.
          </p>
          <div className="two-col" style={{ marginTop: 12 }}>
            <div>
              <p className="label">Model likes</p>
              <div className="list">
                {strongestChampions(model, 6).map((entry) => (
                  <div className="list-row" key={entry.champion}>
                    <span className="name">{entry.champion}</span>
                    <span className="num">+{entry.weight.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="label">Model dislikes</p>
              <div className="list">
                {weakestChampions(model, 6).map((entry) => (
                  <div className="list-row" key={entry.champion}>
                    <span className="name">{entry.champion}</span>
                    <span className="num">{entry.weight.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="two-col">
        <section className="panel">
          <h2>Team strength (Elo) — top 14</h2>
          <div className="list">
            {eloEntries.map(([team, rating]) => (
              <div className="list-row" key={team}>
                <span className="name">{team}</span>
                <div className="mini-bar grow">
                  <span style={{ width: `${Math.max(4, Math.min(100, ((rating - 1300) / 400) * 100))}%` }} />
                </div>
                <span className="num">{rating}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Bring your own data</h2>
          <p className="note">
            The app reads a JSON dataset of games: teams, winner, patch, and the five picks per side with roles. Bans are
            supported by the same shape and light up every ban column when present.
          </p>
          <div className="actions">
            <button className="btn primary" onClick={() => fileRef.current?.click()}>
              Import dataset JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
            <a className="btn" href="data/dataset.json" download>
              Download current dataset
            </a>
          </div>
          {message ? <p className="note" style={{ marginTop: 10 }}>{message}</p> : null}
          <p className="label" style={{ marginTop: 16 }}>
            Plugging in GRID
          </p>
          <p className="note">
            GRID's telemetry export gives per-round events rather than per-game picks. Map its series/game ids onto this shape
            in one transform (see <code>scripts/fetch-leaguepedia.mjs</code> for a worked example against a public source),
            drop the file in <code>public/data/dataset.json</code>, and every screen — scouting, draft model, series plan —
            reads it without a code change.
          </p>
        </section>
      </div>
    </div>
  );
}
