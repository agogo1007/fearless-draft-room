import { useEffect, useMemo, useState } from 'react';
import DataPanel from './components/DataPanel';
import DraftBoard from './components/DraftBoard';
import Scouting from './components/Scouting';
import SeriesPlan from './components/SeriesPlan';
import rawModel from './data/model.json';
import { buildTeamReport, listTeams } from './engine/analysis';
import { createDraft, placeChampion, resetGame, undo, DraftError } from './engine/draft';
import type { WinModel } from './engine/model';
import { addGame, emptySeries, updateGame, type Series } from './engine/series';
import type { Champion, Dataset, FearlessMode, Side } from './engine/types';

const model = rawModel as unknown as WinModel;

type Tab = 'draft' | 'scout' | 'series' | 'data';

const FEARLESS_LABEL: Record<FearlessMode, string> = {
  off: 'Standard (no carry-over)',
  picks: 'Fearless — picks carry',
  'picks-and-bans': 'Fearless — picks and bans carry',
};

export default function App() {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [champions, setChampions] = useState<Champion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('draft');
  const [ourTeam, setOurTeam] = useState('Cloud9');
  const [opponent, setOpponent] = useState('');
  const [fearless, setFearless] = useState<FearlessMode>('picks');
  const [series, setSeries] = useState<Series>(emptySeries('Cloud9', '', 'picks'));
  const [activeGame, setActiveGame] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [opponentNotes, setOpponentNotes] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [datasetResponse, championsResponse] = await Promise.all([
          fetch('data/dataset.json'),
          fetch('data/champions.json'),
        ]);
        if (!datasetResponse.ok) throw new Error(`dataset.json returned ${datasetResponse.status}`);
        const datasetJson = (await datasetResponse.json()) as Dataset;
        const championsJson = (await championsResponse.json()) as { champions: Champion[] };
        if (cancelled) return;
        setDataset(datasetJson);
        setChampions(championsJson.champions);
        const teams = listTeams(datasetJson.games);
        const firstOpponent = teams.find((team) => team !== 'Cloud9') ?? teams[0] ?? '';
        setOpponent(firstOpponent);
        setSeries(addGame(emptySeries('Cloud9', firstOpponent, 'picks'), 'blue'));
      } catch (loadError) {
        if (!cancelled) setError((loadError as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const teams = useMemo(() => (dataset ? listTeams(dataset.games) : []), [dataset]);
  const opponentReport = useMemo(
    () => (dataset && opponent ? buildTeamReport(dataset.games, opponent) : null),
    [dataset, opponent],
  );

  const championRoles = useMemo(() => {
    const roles: Record<string, Record<string, number>> = {};
    if (!dataset) return {};
    for (const game of dataset.games) {
      for (const pick of [...game.bluePicks, ...game.redPicks]) {
        if (!pick.champion) continue;
        const role = pick.role ?? 'Unknown';
        if (role === 'Unknown') continue;
        roles[pick.champion] = roles[pick.champion] ?? {};
        roles[pick.champion][role] = (roles[pick.champion][role] ?? 0) + 1;
      }
    }
    const flat: Record<string, string[]> = {};
    for (const [champion, counts] of Object.entries(roles)) {
      flat[champion] = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([role]) => role);
    }
    return flat;
  }, [dataset]);

  const game = series.games.find((candidate) => candidate.gameNumber === activeGame) ?? series.games[0];

  const resetSeries = (nextOpponent: string, nextFearless: FearlessMode = fearless) => {
    const fresh = addGame(emptySeries(ourTeam, nextOpponent, nextFearless), 'blue');
    setSeries(fresh);
    setActiveGame(1);
    setNotice(null);
  };

  const handlePlace = (champion: string) => {
    if (!game) return;
    try {
      const state = placeChampion(game.state, champion);
      setSeries(updateGame(series, game.gameNumber, { state }));
      setNotice(null);
    } catch (placeError) {
      if (placeError instanceof DraftError) setNotice(placeError.message);
      else throw placeError;
    }
  };

  const handleNextGame = () => {
    if (!game || series.games.length >= series.bestOf) return;
    const nextSide: Side = game.ourSide === 'blue' ? 'red' : 'blue';
    const next = addGame(series, nextSide);
    setSeries(next);
    setActiveGame(next.games[next.games.length - 1].gameNumber);
  };

  if (error) {
    return (
      <div className="app">
        <div className="panel">
          <h2>Data failed to load</h2>
          <p className="note">{error}</p>
          <p className="note">
            Run <code>npm run data:fetch</code> then <code>npm run data:train</code> to rebuild the dataset, or import a
            dataset from the Data tab once the bundled file is present.
          </p>
        </div>
      </div>
    );
  }

  if (!dataset || !game) return <div className="app loading">Loading draft room…</div>;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>Fearless Draft Room</h1>
          <span>Cloud9 × JetBrains · Sky's The Limit 2026</span>
        </div>
        <div className="controls">
          <div className="field">
            <label htmlFor="our-team">Our team</label>
            <select
              id="our-team"
              value={ourTeam}
              onChange={(event) => {
                setOurTeam(event.target.value);
                resetSeries(opponent);
              }}
            >
              {teams.map((team) => (
                <option key={team} value={team}>
                  {team}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="opponent">Opponent</label>
            <select
              id="opponent"
              value={opponent}
              onChange={(event) => {
                setOpponent(event.target.value);
                resetSeries(event.target.value);
              }}
            >
              {teams
                .filter((team) => team !== ourTeam)
                .map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="fearless">Format</label>
            <select
              id="fearless"
              value={fearless}
              onChange={(event) => {
                const mode = event.target.value as FearlessMode;
                setFearless(mode);
                resetSeries(opponent, mode);
              }}
            >
              {(Object.keys(FEARLESS_LABEL) as FearlessMode[]).map((mode) => (
                <option key={mode} value={mode}>
                  {FEARLESS_LABEL[mode]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="game">Game</label>
            <select id="game" value={activeGame} onChange={(event) => setActiveGame(Number(event.target.value))}>
              {series.games.map((candidate) => (
                <option key={candidate.gameNumber} value={candidate.gameNumber}>
                  Game {candidate.gameNumber} ({candidate.ourSide})
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <nav className="tabs">
        {(
          [
            ['draft', 'Draft Room'],
            ['scout', 'Scouting Report'],
            ['series', 'Series Plan'],
            ['data', 'Data & Model'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>

      {notice ? (
        <p className="note" style={{ marginBottom: 12 }}>
          {notice}
        </p>
      ) : null}

      {tab === 'draft' ? (
        <DraftBoard
          series={series}
          game={game}
          champions={champions}
          championRoles={championRoles}
          model={model}
          opponentReport={opponentReport}
          onPlace={handlePlace}
          onUndo={() => setSeries(updateGame(series, game.gameNumber, { state: undo(game.state) }))}
          onReset={() => setSeries(updateGame(series, game.gameNumber, { state: resetGame(game.state) }))}
          onResult={(winner) => setSeries(updateGame(series, game.gameNumber, { winner }))}
          onNextGame={handleNextGame}
          onSide={(side) =>
            setSeries(updateGame(series, game.gameNumber, { ourSide: side, state: createDraft(game.state.fearless, game.state.locked) }))
          }
        />
      ) : null}

      {tab === 'scout' ? (
        <Scouting
          report={opponentReport}
          ourTeam={ourTeam}
          opponent={opponent}
          dataset={dataset}
          model={model}
          championRoles={championRoles}
        />
      ) : null}

      {tab === 'series' ? (
        <SeriesPlan
          series={series}
          model={model}
          championCount={champions.length}
          opponentNotes={opponentNotes}
          onNotes={setOpponentNotes}
        />
      ) : null}

      {tab === 'data' ? (
        <DataPanel
          dataset={dataset}
          model={model}
          championCount={champions.length}
          onImport={(next) => {
            setDataset(next);
            const teamsNext = listTeams(next.games);
            const firstOpponent = teamsNext.find((team) => team !== ourTeam) ?? teamsNext[0] ?? '';
            setOpponent(firstOpponent);
            resetSeries(firstOpponent);
          }}
        />
      ) : null}

      <footer className="footer">
        <span>
          Data: {dataset.meta.source} · {dataset.meta.gameCount ?? dataset.games.length} games · retrieved{' '}
          {dataset.meta.retrievedAt?.slice(0, 10)}
        </span>
        <span>
          Not endorsed by Riot Games. League of Legends and Riot Games are trademarks of Riot Games, Inc. Model: CV AUC{' '}
          {model.metrics.auc} on {model.metrics.games} games.
        </span>
      </footer>
    </div>
  );
}
