// Re-transcribes textbook pages from page images with Claude vision.
// For Hindi chapters whose PDF text layer is too damaged to repair by rules
// (dropped conjuncts, missing halants, doubled letters). Pages are rendered
// to PNG first (scripts/render-pages.py); this reads them and writes one
// corpus file per chapter.
//
//   npx tsx --env-file=.env scripts/transcribe-pages.ts <pagesDir> <chPrefix> <outFile> "<title>" ["<book description>"]
//   e.g. ... pages ch09 corpus-src/hindi-ch09-nyaya.md "न्याय (NCERT Veena Ch 9)"
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const [dir, prefix, outFile, title, book = 'NCERT Class 5 Hindi textbook "वीणा"'] = process.argv.slice(2);
if (!dir || !prefix || !outFile || !title) {
  console.error('usage: transcribe-pages.ts <pagesDir> <chPrefix> <outFile> "<title>" ["<book description>"]');
  process.exit(1);
}

const PROMPT = `This is one page of the ${book}.
Transcribe all of its text exactly as printed. Write Hindi in correct Unicode Devanagari, with
every conjunct written properly (for example क्ष, त्र, ज्ञ, द्ध, द्व, स्त, न्न, च्च, ल्ल, श्र).
Keep paragraph breaks, poem line breaks, question numbers and activity headings.
Leave out page numbers, the running header or footer, and any "Reprint" line.
Ignore pictures unless they contain words an activity needs; then transcribe those words.
Reply with the transcribed text only, no commentary.`;

const client = new Anthropic();

async function transcribe(file: string): Promise<string> {
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 8000,
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: readFileSync(`${dir}/${file}`).toString('base64') } },
        { type: 'text', text: PROMPT },
      ],
    }],
  });
  if (res.stop_reason === 'refusal') throw new Error(`${file}: refused`);
  if (res.stop_reason === 'max_tokens') throw new Error(`${file}: cut off at max_tokens`);
  return res.content.filter(b => b.type === 'text').map(b => (b as { text: string }).text).join('').trim();
}

async function main() {
  const pages = readdirSync(dir).filter(f => f.startsWith(`${prefix}-p`) && f.endsWith('.png')).sort();
  const out: string[] = new Array(pages.length);
  const queue = pages.map((f, i) => ({ f, i }));
  // a few pages at a time: fast, and well inside rate limits
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      out[job.i] = await transcribe(job.f);
      console.log(`  ${job.f}  ${out[job.i].length} chars`);
    }
  }));
  writeFileSync(outFile, `# ${title}\n\n${out.filter(Boolean).join('\n\n')}\n`);
  console.log(`wrote ${outFile} from ${pages.length} pages`);
}
main().catch(e => { console.error(e); process.exit(1); });
