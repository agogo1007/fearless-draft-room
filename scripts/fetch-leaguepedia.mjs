#!/usr/bin/env node
/**
 * Pull real professional draft data from Leaguepedia's public Cargo API and
 * write it as the dataset the app ships with.
 *
 *   node scripts/fetch-leaguepedia.mjs [--team "Cloud9"] [--since 2025-08-01]
 *
 * Source: lol.fandom.com (Leaguepedia), CC-BY-SA 3.0. Game statistics are the
 * property of Riot Games. The API is rate limited, so every request is spaced
 * out and retried with backoff; the committed dataset means the app never has
 * to call the network at runtime.
 *
 * What the API gives us: one row per player per game (champion + role) and one
 * row per game (teams, winner, date, patch). Leaguepedia's ban columns are not
 * exposed through cargoquery, so bans are left empty here; import a GRID or
 * Oracle's Elixir export in the app to fill them in.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://lol.fandom.com/api.php';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const TEAM = arg('team', 'Cloud9');
const SINCE = arg('since', '2025-08-01');
const SCOPE = arg('scope', 'team');
const CACHE = resolve(ROOT, 'data/raw/cache');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cargo({ tables, fields, where, limit = 500, offset = 0 }) {
  // Every response is cached by its exact query, so a re-run resumes instead of
  // re-hitting the rate-limited API.
  await mkdir(CACHE, { recursive: true });
  const key = createHash('sha1').update(JSON.stringify({ tables, fields, where, limit, offset })).digest('hex');
  const cachePath = resolve(CACHE, `${key}.json`);
  try {
    const cached = JSON.parse(await readFile(cachePath, 'utf8'));
    if (Array.isArray(cached)) return cached;
  } catch {
    /* cache miss */
  }
  const params = new URLSearchParams({
    action: 'cargoquery',
    format: 'json',
    tables,
    fields,
    where,
    limit: String(limit),
    offset: String(offset),
  });
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await fetch(`${API}?${params}`, {
      headers: { 'User-Agent': 'FearlessDraftRoom/1.0 (hackathon project; contact: repo owner)' },
    });
    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if (json && json.cargoquery) {
      const rows = json.cargoquery.map((row) => row.title);
      await writeFile(cachePath, JSON.stringify(rows));
      return rows;
    }
    const rateLimited = json && json.error && json.error.code === 'ratelimited';
    const wait = rateLimited ? 15000 * (attempt + 1) : 3000 * (attempt + 1);
    console.warn(`  cargoquery failed (${json?.error?.code ?? 'parse error'}), retrying in ${wait / 1000}s`);
    await sleep(wait);
  }
  throw new Error(`cargoquery kept failing for ${tables}`);
}

async function paged(where, fields, tables, pageSize = 500) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await cargo({ tables, fields, where, limit: pageSize, offset });
    rows.push(...page);
    if (page.length < pageSize) break;
    await sleep(2500);
  }
  return rows;
}

function leagueOf(gameId) {
  const [page, round] = gameId.split('_');
  const parts = page.split('/');
  const league = parts.length > 1 ? parts[0] : 'Other';
  return { league, tournament: `${page}${round ? ` — ${round}` : ''}` };
}

function gameNumberOf(gameId) {
  const parts = gameId.split('_');
  const value = Number(parts[parts.length - 1]);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

async function main() {
  const whereGames =
    SCOPE === 'league'
      ? `(GameId LIKE "LCS/2026%" OR GameId LIKE "LTA North/2026%" OR GameId LIKE "2026 Season World Championship%" OR GameId LIKE "LTA North/2025%") AND DateTime_UTC >= "${SINCE}"`
      : `(Team1="${TEAM}" OR Team2="${TEAM}") AND DateTime_UTC >= "${SINCE}"`;
  console.log(`Fetching games (${SCOPE} scope) since ${SINCE} from Leaguepedia…`);
  const gameRows = await paged(whereGames, 'GameId,Team1,Team2,Winner,DateTime_UTC,Patch', 'ScoreboardGames');
  console.log(`  ${gameRows.length} game rows`);

  const seen = new Set();
  const games = [];
  for (const row of gameRows) {
    const id = row.GameId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const { league, tournament } = leagueOf(id);
    games.push({
      id,
      date: row['DateTime UTC'] ?? '',
      patch: row.Patch ?? '',
      league,
      tournament,
      gameNumber: gameNumberOf(id),
      blueTeam: row.Team1,
      redTeam: row.Team2,
      winner: row.Winner === '1' ? 'blue' : row.Winner === '2' ? 'red' : null,
      bluePicks: [],
      redPicks: [],
      blueBans: [],
      redBans: [],
    });
  }

  console.log('Fetching picks and roles…');
  const byId = new Map(games.map((game) => [game.id, game]));
  const ids = [...byId.keys()];
  const chunkSize = 20;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const where = `GameId IN (${chunk.map((id) => `"${id.replace(/"/g, '\\"')}"`).join(',')})`;
    const rows = await paged(where, 'Link,Team,Champion,Role,IngameRole,GameId', 'ScoreboardPlayers');
    for (const row of rows) {
      const game = byId.get(row.GameId);
      if (!game || !row.Champion) continue;
      const side = row.Team === game.blueTeam ? 'blue' : row.Team === game.redTeam ? 'red' : null;
      if (!side) continue;
      const pick = {
        champion: row.Champion,
        role: normaliseRole(row.Role || row.IngameRole),
        player: (row.Link || '').replace(/\s*\(.*\)$/, ''),
      };
      (side === 'blue' ? game.bluePicks : game.redPicks).push(pick);
    }
    console.log(`  ${Math.min(i + chunkSize, ids.length)}/${ids.length} games`);
    await sleep(2500);
  }

  const complete = games.filter((game) => game.bluePicks.length >= 4 && game.redPicks.length >= 4 && game.winner);
  complete.sort((a, b) => a.date.localeCompare(b.date));
  const patches = [...new Set(complete.map((game) => game.patch).filter(Boolean))].sort();
  const teams = [...new Set(complete.flatMap((game) => [game.blueTeam, game.redTeam]))].sort();

  const dataset = {
    meta: {
      source: 'Leaguepedia (lol.fandom.com) Cargo API — ScoreboardGames + ScoreboardPlayers',
      sourceUrl: 'https://lol.fandom.com/wiki/Special:CargoTables',
      retrievedAt: new Date().toISOString(),
      patchRange: patches.length ? `${patches[0]} – ${patches[patches.length - 1]}` : '',
      notes:
        'Real professional games. Leaguepedia does not expose ban columns through cargoquery, so bans are empty in this snapshot; import a GRID or Oracle\'s Elixir export in the app to fill them. Leaguepedia data is CC-BY-SA 3.0; game statistics are Riot Games property.',
      synthetic: false,
      gameCount: complete.length,
      teamCount: teams.length,
    },
    teams,
    games: complete,
  };

  await mkdir(resolve(ROOT, 'public/data'), { recursive: true });
  await mkdir(resolve(ROOT, 'data/raw'), { recursive: true });
  await writeFile(resolve(ROOT, 'public/data/dataset.json'), JSON.stringify(dataset, null, 2));
  await writeFile(resolve(ROOT, 'data/raw/games.json'), JSON.stringify(dataset.games, null, 2));
  console.log(`Wrote ${complete.length} games, ${teams.length} teams, patches ${dataset.meta.patchRange}`);
}

function normaliseRole(role) {
  const map = {
    top: 'Top',
    jungle: 'Jungle',
    mid: 'Mid',
    bot: 'Bot',
    adc: 'Bot',
    support: 'Support',
  };
  return map[String(role || '').toLowerCase()] ?? 'Unknown';
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
