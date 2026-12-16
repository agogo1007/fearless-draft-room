import { useMemo, useState } from 'react';
import { headToHead, type TeamReport } from '../engine/analysis';
import { counterPlan } from '../engine/recommend';
import type { WinModel } from '../engine/model';
import type { Dataset } from '../engine/types';

interface Props {
  report: TeamReport | null;
  ourTeam: string;
  opponent: string;
  dataset: Dataset;
  model: WinModel;
  championRoles: Record<string, string[]>;
}

type SortKey = 'picks' | 'bans' | 'presence' | 'winRate';

const pct = (value: number | null, digits = 0) => (value === null ? '—' : `${(value * 100).toFixed(digits)}%`);

export default function Scouting({ report, ourTeam, opponent, dataset, model, championRoles }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('presence');
  const [minPicks, setMinPicks] = useState(1);

  const h2h = useMemo(() => headToHead(dataset.games, ourTeam, opponent), [dataset.games, ourTeam, opponent]);

  const rows = useMemo(() => {
    if (!report) return [];
    const filtered = report.picks.filter((stat) => stat.picks >= minPicks);
    return [...filtered].sort((a, b) => {
      if (sortKey === 'winRate') return (b.winRateWhenPicked ?? 0) - (a.winRateWhenPicked ?? 0);
      return b[sortKey] - a[sortKey];
    });
  }, [report, sortKey, minPicks]);

  const counters = useMemo(
    () =>
      counterPlan(
        report,
        model,
        Object.keys(model.weights),
        Object.fromEntries(Object.entries(championRoles).map(([champion, roles]) => [champion, roles[0] ?? 'Unknown'])),
      ),
    [report, model, championRoles],
  );

  if (!report) return <div className="panel">No data for this opponent yet.</div>;

  const totalBans = report.bans.reduce((sum, stat) => sum + stat.bans, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="panel">
        <div className="team-head">
          <h2 style={{ margin: 0 }}>Scouting report — {report.team}</h2>
          <span className="note">
            {report.dateRange.from.slice(0, 10)} → {report.dateRange.to.slice(0, 10)} · patches {report.patches.join(', ') || 'n/a'}
          </span>
        </div>
        <div className="stats-row">
          <div className="stat">
            <div className="k">Games</div>
            <div className="v">{report.games}</div>
            <div className="sub">
              {report.sideGames.blue} blue / {report.sideGames.red} red
            </div>
          </div>
          <div className="stat">
            <div className="k">Win rate</div>
            <div className="v">{pct(report.winRate, 1)}</div>
            <div className="sub">
              95% CI {pct(report.winRateInterval.low)}–{pct(report.winRateInterval.high)}
            </div>
          </div>
          <div className="stat">
            <div className="k">Distinct champions</div>
            <div className="v">{report.picks.length}</div>
            <div className="sub">picked at least once</div>
          </div>
          <div className="stat">
            <div className="k">Bans recorded</div>
            <div className="v">{totalBans}</div>
            <div className="sub">source has no ban columns</div>
          </div>
          <div className="stat">
            <div className="k">Head to head</div>
            <div className="v">
              {h2h.teamAWins}–{h2h.teamBWins}
            </div>
            <div className="sub">{h2h.games} games vs {ourTeam}</div>
          </div>
        </div>

        <div className="picker-head">
          <span className="note">Sort by</span>
          <div className="chips">
            {(['presence', 'picks', 'bans', 'winRate'] as SortKey[]).map((key) => (
              <button key={key} className={`chip ${sortKey === key ? 'active' : ''}`} onClick={() => setSortKey(key)}>
                {key === 'winRate' ? 'win % when picked' : key}
              </button>
            ))}
          </div>
          <span className="note">Min picks</span>
          <div className="chips">
            {[1, 2, 3, 5].map((value) => (
              <button key={value} className={`chip ${minPicks === value ? 'active' : ''}`} onClick={() => setMinPicks(value)}>
                {value}+
              </button>
            ))}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th onClick={() => setSortKey('picks')}>Champion</th>
              <th onClick={() => setSortKey('picks')}>Picks</th>
              <th>Pick rate</th>
              <th onClick={() => setSortKey('bans')}>Bans</th>
              <th onClick={() => setSortKey('presence')}>Presence</th>
              <th onClick={() => setSortKey('winRate')}>Win % when picked</th>
              <th>Roles</th>
              <th>Game 3+</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 24).map((stat) => (
              <tr key={stat.champion}>
                <td style={{ fontWeight: 500 }}>{stat.champion}</td>
                <td>{stat.picks}</td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div className="mini-bar">
                      <span style={{ width: `${Math.min(100, stat.pickRate * 100)}%` }} />
                    </div>
                    {pct(stat.pickRate)}
                  </div>
                </td>
                <td>{stat.bans || '—'}</td>
                <td>{pct(stat.presenceRate)}</td>
                <td>
                  {pct(stat.winRateWhenPicked)}{' '}
                  <span className="note">({stat.gamesPicked})</span>
                </td>
                <td className="note">
                  {Object.entries(stat.roles)
                    .sort((a, b) => b[1] - a[1])
                    .map(([role, count]) => `${role} ${count}`)
                    .join(', ')}
                </td>
                <td>{stat.byGameNumber['3'] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="note" style={{ marginTop: 8 }}>
          Sample size is shown for every rate. Small samples are labelled rather than smoothed away: a champion picked twice
          is not a tendency, and the counter plan below only uses champions with 2+ picks.
        </p>
      </section>

      <div className="two-col">
        <section className="panel">
          <h2>First-pick priority</h2>
          <div className="list">
            {report.firstPickTendencies.map((entry) => (
              <div className="list-row" key={entry.champion}>
                <span className="name">{entry.champion}</span>
                <div className="mini-bar grow">
                  <span style={{ width: `${Math.min(100, entry.share * 100)}%` }} />
                </div>
                <span className="num">
                  {entry.count}× · {pct(entry.share)}
                </span>
              </div>
            ))}
            {report.firstPickTendencies.length === 0 ? <p className="note">No first picks recorded.</p> : null}
          </div>
          <h2 style={{ marginTop: 16 }}>Role pools</h2>
          <div className="three-col">
            {Object.entries(report.rolePool)
              .filter(([role]) => role !== 'Unknown')
              .map(([role, entries]) => (
                <div key={role}>
                  <p className="label">{role}</p>
                  <div className="list">
                    {entries.slice(0, 5).map((entry) => (
                      <div className="list-row" key={entry.champion}>
                        <span className="name">{entry.champion}</span>
                        <span className="num">{entry.count}×</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </section>

        <section className="panel">
          <h2>Fearless shift — game 3 and beyond</h2>
          <p className="note">
            {report.fearlessShift.earlyGames} games in games 1–2, {report.fearlessShift.lateGames} in games 3+. Fearless removes
            earlier picks, so this is where a comfort pool breaks.
          </p>
          <p className="label" style={{ marginTop: 12 }}>
            Disappears in game 3+
          </p>
          <div className="list">
            {report.fearlessShift.championsThatDisappear.map((entry) => (
              <div className="list-row" key={entry.champion}>
                <span className="name">{entry.champion}</span>
                <div className="mini-bar grow">
                  <span style={{ width: `${Math.min(100, entry.earlyShare * 100)}%` }} />
                </div>
                <span className="num">
                  {pct(entry.earlyShare)} → {pct(entry.lateShare)}
                </span>
              </div>
            ))}
            {report.fearlessShift.championsThatDisappear.length === 0 ? <p className="note">No drop-offs in the sample.</p> : null}
          </div>
          <p className="label" style={{ marginTop: 12 }}>
            Appears in game 3+
          </p>
          <div className="list">
            {report.fearlessShift.championsThatAppear.map((entry) => (
              <div className="list-row" key={entry.champion}>
                <span className="name">{entry.champion}</span>
                <div className="mini-bar grow">
                  <span style={{ width: `${Math.min(100, entry.lateShare * 100)}%` }} />
                </div>
                <span className="num">
                  {pct(entry.earlyShare)} → {pct(entry.lateShare)}
                </span>
              </div>
            ))}
            {report.fearlessShift.championsThatAppear.length === 0 ? <p className="note">No new picks in the sample.</p> : null}
          </div>
        </section>
      </div>

      <section className="panel">
        <h2>Counter plan — their most reliable picks</h2>
        <div className="three-col">
          {counters.map((entry) => (
            <div className="stat" key={entry.threat}>
              <div className="k">Their pick</div>
              <div className="v">{entry.threat}</div>
              <div className="sub">
                {entry.threatRole} · {entry.threatGames} picks · {pct(entry.threatShare)} of their games
              </div>
              <p className="label" style={{ marginTop: 10 }}>
                Model-preferred answers
              </p>
              <div className="chips">
                {entry.counters.map((champion) => (
                  <span className="chip" key={champion}>
                    {champion}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {counters.length === 0 ? <p className="note">Not enough picks in the sample to build a counter plan.</p> : null}
        </div>
      </section>
    </div>
  );
}
