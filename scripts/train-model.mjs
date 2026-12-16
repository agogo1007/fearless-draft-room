#!/usr/bin/env node
/**
 * Train the champion-presence win-probability model.
 *
 *   node scripts/train-model.mjs [--l2 0.02] [--epochs 4000] [--lr 0.5]
 *
 * Features: for every game, +1 for each champion on blue, -1 for each champion
 * on red, plus an intercept that absorbs blue-side advantage. Target: blue win.
 * Model: L2-regularised logistic regression, batch gradient descent, written
 * out as plain numbers so the browser can score a draft with no dependencies.
 *
 * Metrics are reported on a stratified 5-fold cross-validation so the number in
 * the app is an out-of-sample estimate, not training accuracy.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? Number(args[index + 1]) : fallback;
};
const L2 = arg('l2', 0.02);
const EPOCHS = arg('epochs', 4000);
const LR = arg('lr', 0.5);
const MIN_GAMES = arg('min-games', 1);

const dataset = JSON.parse(await readFile(resolve(ROOT, 'public/data/dataset.json'), 'utf8'));
const games = dataset.games.filter((game) => game.winner && game.bluePicks.length === 5 && game.redPicks.length === 5);

// Champions seen in fewer games than --min-games get no weight of their own:
// with a few hundred games, a champion picked twice is noise, and giving it a
// parameter only helps the model memorise the training set.
const appearances = new Map();
for (const game of games) {
  for (const pick of [...game.bluePicks, ...game.redPicks]) {
    appearances.set(pick.champion, (appearances.get(pick.champion) ?? 0) + 1);
  }
}
const champions = [...appearances.entries()]
  .filter(([, count]) => count >= MIN_GAMES)
  .map(([champion]) => champion)
  .sort();
const index = new Map(champions.map((champion, i) => [champion, i]));

/**
 * Team strength from a chronological Elo pass. Each game only sees results of
 * games played before it, so nothing leaks forward in time. Draft-time win
 * probability is a function of who is playing as much as what they picked, and
 * a model that ignores team strength ends up explaining noise.
 */
const elo = new Map();
const BASE = 1500;
const K = 24;
const eloDiff = new Map();
for (const game of [...games].sort((a, b) => a.date.localeCompare(b.date))) {
  const blue = elo.get(game.blueTeam) ?? BASE;
  const red = elo.get(game.redTeam) ?? BASE;
  eloDiff.set(game, (blue - red) / 400);
  const expected = 1 / (1 + 10 ** ((red - blue) / 400));
  const actual = game.winner === 'blue' ? 1 : 0;
  elo.set(game.blueTeam, blue + K * (actual - expected));
  elo.set(game.redTeam, red + K * (expected - actual));
}
const finalElo = [...elo.entries()].sort((a, b) => b[1] - a[1]);

/** Sparse feature vector as [featureIndex, value] pairs, plus the label. */
function encode(game) {
  // Feature 0 is the Elo difference; champion weights start at index 1.
  const features = [[0, eloDiff.get(game) ?? 0]];
  for (const pick of game.bluePicks) {
    const i = index.get(pick.champion);
    if (i !== undefined) features.push([i + 1, 1]);
  }
  for (const pick of game.redPicks) {
    const i = index.get(pick.champion);
    if (i !== undefined) features.push([i + 1, -1]);
  }
  return { features, y: game.winner === 'blue' ? 1 : 0 };
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

function train(samples, { l2 = L2, epochs = EPOCHS, lr = LR } = {}) {
  const weights = new Float64Array(champions.length + 1);
  let intercept = 0;
  const n = samples.length;
  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const gradW = new Float64Array(champions.length + 1);
    let gradB = 0;
    for (const sample of samples) {
      let z = intercept;
      for (const [i, v] of sample.features) z += weights[i] * v;
      const error = sigmoid(z) - sample.y;
      gradB += error;
      for (const [i, v] of sample.features) gradW[i] += error * v;
    }
    intercept -= (lr * gradB) / n;
    for (let i = 0; i < weights.length; i += 1) {
      // The Elo feature is not shrunk: it is one well-supported parameter.
      const penalty = i === 0 ? 0 : l2;
      weights[i] -= lr * (gradW[i] / n + penalty * weights[i]);
    }
  }
  return { weights, intercept };
}

function predict(model, sample) {
  let z = model.intercept;
  for (const [i, v] of sample.features) z += model.weights[i] * v;
  return sigmoid(z);
}

function auc(pairs) {
  const sorted = [...pairs].sort((a, b) => a.p - b.p);
  let rankSum = 0;
  let positives = 0;
  sorted.forEach((pair, i) => {
    if (pair.y === 1) {
      rankSum += i + 1;
      positives += 1;
    }
  });
  const negatives = sorted.length - positives;
  if (!positives || !negatives) return 0.5;
  return (rankSum - (positives * (positives + 1)) / 2) / (positives * negatives);
}

function stratifiedFolds(samples, k, seed = 42) {
  const random = (() => {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  })();
  const positives = samples.filter((s) => s.y === 1);
  const negatives = samples.filter((s) => s.y === 0);
  const shuffle = (list) => list.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  const folds = Array.from({ length: k }, () => []);
  shuffle(positives).forEach((sample, i) => folds[i % k].push(sample));
  shuffle(negatives).forEach((sample, i) => folds[i % k].push(sample));
  return folds;
}

const samples = games.map(encode);
const folds = stratifiedFolds(samples, 5);

let aucSum = 0;
let logLossSum = 0;
let accuracySum = 0;
let holdoutCount = 0;
for (let fold = 0; fold < folds.length; fold += 1) {
  const test = folds[fold];
  const trainSet = folds.filter((_, i) => i !== fold).flat();
  const model = train(trainSet);
  const pairs = test.map((sample) => ({ p: predict(model, sample), y: sample.y }));
  aucSum += auc(pairs);
  let logLoss = 0;
  let correct = 0;
  for (const pair of pairs) {
    const p = Math.min(Math.max(pair.p, 1e-6), 1 - 1e-6);
    logLoss += -(pair.y * Math.log(p) + (1 - pair.y) * Math.log(1 - p));
    if ((pair.p >= 0.5 ? 1 : 0) === pair.y) correct += 1;
  }
  logLossSum += logLoss / pairs.length;
  accuracySum += correct / pairs.length;
  holdoutCount += test.length;
}

const finalModel = train(samples);
const weights = {};
champions.forEach((champion, i) => {
  const value = finalModel.weights[i + 1];
  if (Math.abs(value) > 1e-6) weights[champion] = Number(value.toFixed(5));
});
const eloWeight = Number(finalModel.weights[0].toFixed(5));

const patches = [...new Set(games.map((g) => g.patch).filter(Boolean))].sort();
const output = {
  intercept: Number(finalModel.intercept.toFixed(5)),
  eloWeight,
  weights,
  metrics: {
    games: games.length,
    auc: Number((aucSum / folds.length).toFixed(4)),
    logLoss: Number((logLossSum / folds.length).toFixed(4)),
    accuracy: Number((accuracySum / folds.length).toFixed(4)),
    holdoutGames: holdoutCount,
    method: '5-fold stratified cross-validation',
  },
  patchRange: patches.length ? `${patches[0]} – ${patches[patches.length - 1]}` : '',
  trainedAt: new Date().toISOString(),
  source: dataset.meta.source,
  teamElo: Object.fromEntries(finalElo.map(([team, rating]) => [team, Math.round(rating)])),
};

await writeFile(resolve(ROOT, 'src/data/model.json'), JSON.stringify(output, null, 2));
console.log(
  `Trained on ${games.length} games, ${champions.length} champions — CV AUC ${output.metrics.auc}, logLoss ${output.metrics.logLoss}, accuracy ${output.metrics.accuracy}`,
);
const top = Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 8);
const bottom = Object.entries(weights).sort((a, b) => a[1] - b[1]).slice(0, 8);
console.log('Strongest:', top.map(([c, w]) => `${c} ${w.toFixed(2)}`).join(', '));
console.log('Weakest:  ', bottom.map(([c, w]) => `${c} ${w.toFixed(2)}`).join(', '));
