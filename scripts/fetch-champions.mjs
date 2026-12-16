#!/usr/bin/env node
/**
 * Build the champion pool from Riot's Data Dragon CDN (public, no key needed).
 *
 *   node scripts/fetch-champions.mjs
 *
 * Writes public/data/champions.json: id, display name and Riot class tags for
 * every champion in the current patch. The app uses it for the picker and for
 * role filtering; the role a champion is actually played in comes from the
 * match data, not from these tags.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const versions = await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json();
const version = versions[0];
const data = await (await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`)).json();

const champions = Object.values(data.data)
  .map((champion) => ({
    id: champion.id,
    name: champion.name,
    tags: champion.tags ?? [],
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

await mkdir(resolve(ROOT, 'public/data'), { recursive: true });
await writeFile(
  resolve(ROOT, 'public/data/champions.json'),
  JSON.stringify({ version, champions }, null, 2),
);
console.log(`Wrote ${champions.length} champions for patch ${version}`);
