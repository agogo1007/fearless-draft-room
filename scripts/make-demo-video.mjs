#!/usr/bin/env node
/**
 * Build a captioned demo video from the real app, headless.
 *
 *   npm run build && node scripts/make-demo-video.mjs
 *
 * It drives the built app in Chrome, captures frames while the draft is filled
 * in by the tool's own recommendations, then stitches frames and captioned
 * panels into demo/fearless-draft-room-demo.mp4 with ffmpeg. No face, no voice —
 * captions only, which is what the hackathon rules allow.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = process.cwd();
const TMP = '/tmp/demo-frames';
const OUT_DIR = resolve(ROOT, 'demo');
const OUT = resolve(OUT_DIR, 'fearless-draft-room-demo.mp4');
const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const W = 1440;
const H = 810;
const PORT = 4174;
const URL = `http://localhost:${PORT}/`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function ffmpeg(args) {
  const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`ffmpeg failed: ${result.stderr}`);
}

/** Wrap a caption into at most three lines of ~72 characters. */
function wrap(text, width = 74) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, 3);
}

/**
 * Screenshot -> 1440x810 slide with a caption bar at the bottom.
 * Caption text goes through a textfile so apostrophes, colons and percent signs
 * cannot break ffmpeg's filter parser.
 */
function makeSlide(input, output, caption, index) {
  const lines = wrap(caption);
  const drawtext = lines
    .map((line, lineIndex) => {
      const textFile = resolve(TMP, `caption-${index}-${lineIndex}.txt`);
      writeFileSync(textFile, line);
      return `drawtext=fontfile=${FONT}:textfile=${textFile}:fontcolor=white:fontsize=27:x=56:y=${H - 96 + lineIndex * 32}`;
    })
    .join(',');
  ffmpeg([
    '-i',
    input,
    '-vf',
    `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:0:color=0x0b0f18,` +
      `drawbox=x=0:y=${H - 118}:w=${W}:h=118:color=0x05080e@0.88:t=fill,` +
      `drawbox=x=0:y=${H - 120}:w=${W}:h=2:color=0x22d3ee@0.9:t=fill,${drawtext}`,
    '-frames:v',
    '1',
    output,
  ]);
}

function makeCard(output, title, subtitle) {
  writeFileSync(resolve(TMP, 'card-title.txt'), title);
  writeFileSync(resolve(TMP, 'card-subtitle.txt'), subtitle);
  ffmpeg([
    '-f',
    'lavfi',
    '-i',
    `color=c=0x080b12:s=${W}x${H}:d=1`,
    '-vf',
    `drawtext=fontfile=${FONT_BOLD}:textfile=${resolve(TMP, 'card-title.txt')}:fontcolor=0xe7eefb:fontsize=64:x=(w-text_w)/2:y=(h/2)-70,` +
      `drawtext=fontfile=${FONT}:textfile=${resolve(TMP, 'card-subtitle.txt')}:fontcolor=0x8ea0bd:fontsize=26:x=(w-text_w)/2:y=(h/2)+20,` +
      `drawbox=x=(w-140)/2:y=(h/2)+80:w=140:h=3:color=0x22d3ee:t=fill`,
    '-frames:v',
    '1',
    output,
  ]);
}

async function clickChampion(page, name) {
  return page.evaluate((wanted) => {
    const nodes = [...document.querySelectorAll('.champion-grid .champion')];
    const target = nodes.find((node) => (node.textContent ?? '').trim().startsWith(wanted));
    if (!target || target.hasAttribute('disabled')) return false;
    target.click();
    return true;
  }, name);
}

async function clickTab(page, label) {
  return page.evaluate((wanted) => {
    const nodes = [...document.querySelectorAll('.tabs button')];
    const target = nodes.find((node) => (node.textContent ?? '').trim() === wanted);
    if (!target) return false;
    target.click();
    return true;
  }, label);
}

await rm(TMP, { recursive: true, force: true });
await mkdir(TMP, { recursive: true });
await mkdir(OUT_DIR, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
for (let i = 0; i < 60; i += 1) {
  try {
    const response = await fetch(URL);
    if (response.ok) break;
  } catch {
    /* wait */
  }
  await sleep(250);
}

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  defaultViewport: { width: W, height: H },
});

const scenes = [];

try {
  const page = await browser.newPage();
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.champion-grid .champion', { timeout: 20000 });
  await sleep(600);

  const shot = async (name) => {
    const path = resolve(TMP, `${name}.png`);
    await page.screenshot({ path });
    return path;
  };

  // Scene 1: the empty draft room.
  scenes.push({ image: await shot('01-empty'), duration: 5, caption: 'The professional 20-step draft order: 10 bans, 10 picks, both phases.' });

  // Scene 2: draft by following the tool's own recommendations, one frame per slot.
  const frames = [];
  for (let slot = 0; slot < 20; slot += 1) {
    const pick = await page.evaluate(() => {
      const first = document.querySelector('.suggestion .champ');
      return first ? (first.textContent ?? '').trim() : null;
    });
    if (!pick) break;
    const ok = await clickChampion(page, pick);
    if (!ok) break;
    await sleep(150);
    frames.push(await shot(`02-draft-${String(slot).padStart(2, '0')}`));
  }
  for (const frame of frames) {
    scenes.push({
      image: frame,
      duration: 0.55,
      caption: 'Every slot ranks the legal champions: model impact in this exact board state, plus how much the opponent wants them.',
    });
  }

  // Scene 3: completed draft, win probability, model honesty.
  scenes.push({
    image: await shot('03-complete'),
    duration: 8,
    caption: 'Live win probability with a 95% band, and the model card on screen: 443 games, cross-validated AUC 0.625.',
  });

  // Scene 4: scouting report.
  await clickTab(page, 'Scouting Report');
  await sleep(900);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  scenes.push({
    image: await shot('04-scouting'),
    duration: 8,
    caption: 'Scouting from 443 real pro games: pick rate, presence, win rate and roles — each with its sample size.',
  });

  await page.evaluate(() => {
    const heading = [...document.querySelectorAll('.panel h2')].find((node) => (node.textContent ?? '').includes('Fearless shift'));
    heading?.scrollIntoView({ block: 'start' });
  });
  await sleep(600);
  scenes.push({
    image: await shot('05-fearless-shift'),
    duration: 8,
    caption: 'The Fearless shift: which comfort picks disappear in game 3, and which champions replace them.',
  });

  // Scene 5: series plan and exports.
  await clickTab(page, 'Series Plan');
  await sleep(700);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  scenes.push({
    image: await shot('06-series'),
    duration: 8,
    caption: 'Game 1 to game 5 with the pool burning down — and one click to the CSV, the stage one-pager, the JSON.',
  });

  // Scene 6: data and model provenance.
  await clickTab(page, 'Data & Model');
  await sleep(700);
  scenes.push({
    image: await shot('07-data'),
    duration: 8,
    caption: 'Data provenance and the model card, plus an import path for GRID telemetry.',
  });
} finally {
  await browser.close();
  server.kill('SIGTERM');
}

// Render every scene into a 1440x810 slide.
const slideFiles = [];
scenes.forEach((scene, index) => {
  const slide = resolve(TMP, `slide-${String(index).padStart(3, '0')}.png`);
  makeSlide(scene.image, slide, scene.caption, index);
  slideFiles.push({ path: slide, duration: scene.duration });
});

const titleCard = resolve(TMP, 'slide-title.png');
makeCard(titleCard, 'Fearless Draft Room', "Cloud9 x JetBrains - Sky's The Limit 2026 - Category 2 (LoL)");
const endCard = resolve(TMP, 'slide-end.png');
makeCard(endCard, 'Fearless Draft Room', 'MIT licensed - static bundle - no backend - 443 pro games in the box');

const allSlides = [{ path: titleCard, duration: 4 }, ...slideFiles, { path: endCard, duration: 5 }];

const concatFile = resolve(TMP, 'concat.txt');
const concatBody = allSlides.map((slide) => `file '${slide.path}'\nduration ${slide.duration}`).join('\n');
await writeFile(concatFile, `${concatBody}\nfile '${allSlides[allSlides.length - 1].path}'\n`);

ffmpeg([
  '-f',
  'concat',
  '-safe',
  '0',
  '-i',
  concatFile,
  '-vf',
  `fps=30,format=yuv420p`,
  '-c:v',
  'libx264',
  '-preset',
  'medium',
  '-crf',
  '22',
  '-movflags',
  '+faststart',
  OUT,
]);

const total = allSlides.reduce((sum, slide) => sum + slide.duration, 0);
console.log(`Wrote ${OUT} (${total.toFixed(0)}s, ${allSlides.length} scenes)`);
