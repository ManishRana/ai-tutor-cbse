// Re-seeds ONLY the corpus table from corpus-src/*.md (families, sessions,
// memory untouched). Filename convention: <subject>-<chapter>-<slug>.md
import 'dotenv/config';
import { readFileSync, readdirSync } from 'node:fs';
import { db } from '../src/lib/db';
import { corpus } from '../src/lib/schema';

async function main() {
  const files = readdirSync('corpus-src').filter(f => f.endsWith('.md'));
  if (files.length === 0) {
    console.error('corpus-src has no .md files. Build the book text first (see README). Nothing changed.');
    process.exit(1);
  }
  await db.delete(corpus);
  let n = 0;
  for (const f of files) {
    const [subject, chapter, ...slug] = f.replace(/\.md$/, '').split('-');
    const contentMd = readFileSync(`corpus-src/${f}`, 'utf8');
    // first markdown heading is the human title, fall back to the slug
    const title = contentMd.match(/^#\s*(.+)$/m)?.[1]?.replace(/\s*\(NCERT.*$/, '') ?? slug.join(' ');
    await db.insert(corpus).values({ subject, chapter, title, contentMd, source: f });
    n++;
  }
  console.log(`ingested ${n} corpus files`);
}
main();
