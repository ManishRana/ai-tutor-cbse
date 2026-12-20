// Checks Hindi corpus files for PDF text-extraction damage. Read-only.
// Each check looks for a sequence that cannot occur in correct Hindi, so a
// clean chapter reports zeros. Damaged chapters are fixed by re-transcribing
// their pages (scripts/transcribe-pages.ts), not by patching the text.
//
//   node scripts/check-hindi-corpus.mjs              all hindi-*.md
//   node scripts/check-hindi-corpus.mjs ch02 ch09    only these chapters
import { readFileSync, readdirSync } from 'node:fs';

const SIGN = '[\\u093E-\\u094C\\u0901-\\u0903]';
const CHECKS = {
  // बााहर: a vowel sign printed twice
  doubledSign: new RegExp(`(${SIGN})\\1`, 'g'),
  // चचेरा ा: a vowel sign starting a word
  orphanSign: new RegExp(`(?<=\\s)${SIGN}`, 'g'),
  // पक्ी, सिद्ार्थ: halant straight into a vowel sign = a dropped consonant
  droppedLetter: new RegExp(`\\u094D\\u200D?${SIGN}`, 'g'),
  // ê ° � and private-use glyphs from the PDF font
  oddGlyph: /[êĹ«°�-]/g,
};
// Doubled consonants are real in some words; anything else is reported.
const REAL_DOUBLES = new Set(['कक्षा', 'उससे', 'इससे', 'जिससे', 'किससे', 'मानना', 'जानने', 'सुनने', 'बनने',
  'भुनने', 'रुककर', 'चचेरा', 'चचेरे', 'अंततः', 'तत्पश्चात', 'नन्ही', 'गगनयान', 'व्योममित्र', 'ममता',
  'पपीता', 'ललकार', 'ककड़ी', 'बबूल', 'लोककथा', 'ततैया']);
const DOUBLE_CONS = /[ऀ-ॿ‌‍]*([क-ह])\1[ऀ-ॿ‌‍]*/g;

const only = process.argv.slice(2);
const dir = new URL('../corpus-src/', import.meta.url);
let damaged = 0;
for (const f of readdirSync(dir).filter(n => n.startsWith('hindi-') && n.endsWith('.md'))) {
  if (only.length && !only.some(c => f.includes(`-${c}-`))) continue;
  const t = readFileSync(new URL(f, dir), 'utf8');
  const counts = Object.fromEntries(Object.entries(CHECKS).map(([k, re]) => [k, (t.match(re) ?? []).length]));
  const doubles = [...new Set([...t.matchAll(DOUBLE_CONS)].map(m => m[0]).filter(w => !REAL_DOUBLES.has(w)))];
  counts.doubledConsonant = doubles.length;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total) damaged++;
  console.log(`${total ? 'DAMAGED' : 'clean  '}  ${f.padEnd(36)} ${Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(' · ')}`);
  if (doubles.length) console.log(`         doubled consonants: ${doubles.slice(0, 12).join('  ')}${doubles.length > 12 ? '  …' : ''}`);
}
process.exit(damaged ? 1 : 0);
