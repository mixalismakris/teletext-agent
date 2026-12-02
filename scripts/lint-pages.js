#!/usr/bin/env node
/**
 * scripts/lint-pages.js — check every pages/*.json against the teletext medium.
 *
 * Uses checkPage() from agent/sanitize.js. Prints ✓ / ✗ per file with the
 * problems, exits 1 if any page breaks the medium (or is not valid JSON).
 *
 * Run: node scripts/lint-pages.js   (works from any working directory)
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPage } from '../agent/sanitize.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PAGES_DIR = join(ROOT, 'pages');

let files;
try {
  files = readdirSync(PAGES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => join(PAGES_DIR, f));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
  files = [];
}

if (files.length === 0) {
  console.log('lint-pages: no pages/*.json files to check');
  process.exit(0);
}

let failed = 0;
for (const file of files) {
  const name = relative(ROOT, file);
  let problems;
  try {
    problems = checkPage(JSON.parse(readFileSync(file, 'utf8')));
  } catch (err) {
    problems = [`not valid JSON: ${err.message}`];
  }
  if (problems.length === 0) {
    console.log(`✓ ${name}`);
  } else {
    failed++;
    console.log(`✗ ${name}`);
    for (const p of problems) console.log(`    - ${p}`);
  }
}

console.log(`\n${files.length - failed}/${files.length} pages fit the medium`);
process.exit(failed > 0 ? 1 : 0);
