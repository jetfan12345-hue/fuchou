#!/usr/bin/env node
// Build a clean public Cloudflare Pages deploy folder without migrations/, wrangler.toml, or tests.
// Usage: node scripts/stage-deploy.mjs [outDir]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || '/tmp/fuchou-deploy-stage');

const INCLUDE = ['index.html', 'style.css', '.assetsignore', 'src', 'assets', 'functions'];
const FORBIDDEN = ['migrations', 'wrangler.toml', 'test', 'scripts', 'package.json'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const rel of INCLUDE) {
  const src = path.join(ROOT, rel);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(OUT, rel), { recursive: true });
}

for (const bad of FORBIDDEN) {
  const p = path.join(OUT, bad);
  if (fs.existsSync(p)) {
    throw new Error(`Forbidden file leaked into deploy stage: ${bad}`);
  }
}

console.log(`Staged clean public deploy artifact at ${OUT}`);
