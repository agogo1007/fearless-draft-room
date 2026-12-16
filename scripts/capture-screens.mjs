#!/usr/bin/env node
/**
 * Drive the built app in headless Chrome and capture the screens used in the
 * README and the demo video. Run after `npm run build`:
 *
 *   node scripts/capture-screens.mjs
 */
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = process.cwd();
const OUT = resolve(ROOT, 'screenshots');
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(url, attempts = 40) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error('preview server did not start');
}

async function clickText(page, selector, text) {
  const clicked = await page.evaluate(
    (sel, wanted) => {
      const nodes = [...document.querySelectorAll(sel)];
      const target = nodes.find((node) => (node.textContent ?? '').trim().startsWith(wanted));
      if (!target || target.hasAttribute('disabled')) return false;
      target.click();
      return true;
    },
    selector,
    text,
  );
  return clicked;
}

/** Draft the whole game by taking the tool's own top recommendation each slot. */
async function draftByRecommendation(page, slots) {
  for (let i = 0; i < slots; i += 1) {
    const pick = await page.evaluate(() => {
      const first = document.querySelector('.suggestion .champ');
      return first ? (first.textContent ?? '').trim() : null;
    });
    if (!pick) break;
    const clicked = await clickText(page, '.champion-grid .champion', pick);
    if (!clicked) console.warn(`could not click ${pick}`);
    await sleep(120);
  }
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  cwd: ROOT,
  stdio: 'ignore',
});
await waitForServer(URL);
await mkdir(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=1'],
  defaultViewport: { width: 1440, height: 1000 },
});

try {
  const page = await browser.newPage();
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.champion-grid .champion', { timeout: 15000 });
  await sleep(500);
  await page.screenshot({ path: resolve(OUT, '01-draft-room-empty.png') });

  // Draft the first half by following the tool's recommendations.
  await draftByRecommendation(page, 11);
  await sleep(400);
  await page.screenshot({ path: resolve(OUT, '02-draft-room-mid-draft.png') });

  // Finish the draft so the win-probability and result controls are populated.
  await draftByRecommendation(page, 9);
  await sleep(500);
  await page.screenshot({ path: resolve(OUT, '03-draft-room-complete.png') });

  // Scouting report for the selected opponent.
  await clickText(page, '.tabs button', 'Scouting Report');
  await sleep(700);
  await page.screenshot({ path: resolve(OUT, '04-scouting-report.png') });
  await page.screenshot({ path: resolve(OUT, '04b-scouting-report-full.png'), fullPage: true });

  // Series plan with exports.
  await clickText(page, '.tabs button', 'Series Plan');
  await sleep(500);
  await page.screenshot({ path: resolve(OUT, '05-series-plan.png') });

  // Data and model card.
  await clickText(page, '.tabs button', 'Data & Model');
  await sleep(500);
  await page.screenshot({ path: resolve(OUT, '06-data-and-model.png') });
  await page.screenshot({ path: resolve(OUT, '06b-data-and-model-full.png'), fullPage: true });

  console.log('screenshots written to', OUT);
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
