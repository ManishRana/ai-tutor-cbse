// Round-trip listen check: tutor text -> the app's speech pipeline -> Sarvam
// voice -> Sarvam speech-to-text, then checks the transcript for the words a
// listener must hear. Catches "correct text, wrong sound". Saves each audio
// clip to listen-check/ so a person can play them too.
// Costs a few rupees of Sarvam calls: npx tsx --env-file=.env scripts/listen-check.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { SentenceCutter, splitSpeakable } from '../src/lib/chunks';
import { toSpeakable, englishNumbersToWords } from '../src/lib/speakable';
import { textToSpeech, speechToText } from '../src/lib/sarvam';

// whole: true = the chat 🔊 button path (whole message normalized at once, so
// English and Hindi lines can share one chunk); default = voice-mode streaming.
type Case = { name: string; md: string; hear: RegExp[]; whole?: boolean };

const CASES: Case[] = [
  { name: 'mixed-number-kg', md: '4 1/2 kg = 4500 g.', hear: [/kilo/i, /gram/i, /half|1\/2|one by two|1 by 2/i] },
  { name: 'rupees-streamed', md: 'A pen costs Rs. 60, and a book costs Rs. 40.', hear: [/rupee|₹/i, /60|sixty/i, /40|forty/i] },
  { name: 'question-compare', md: 'Is 4500 g > 4 kg?', hear: [/greater/i, /kilo/i] },
  { name: 'less-than-fractions', md: 'So 4/6 < 4/5.', hear: [/less/i] },
  { name: 'square-root', md: '5² = 25 and √49 = 7.', hear: [/square/i, /root/i] },
  { name: 'millilitre-litre', md: 'Pour 250 ml of water into a 1 L jug.', hear: [/milli/i, /lit(re|er)/i] },
  { name: 'percent', md: '50% of 20 is 10.', hear: [/percent|%/i] },
  { name: 'times', md: '3 x 4 = 12.', hear: [/times|into|×|multipl/i, /12|twelve/i] },
  { name: 'kilometre', md: 'The school is 5 km away.', hear: [/kilomet/i] },
  { name: 'hindi-units-money', md: 'इसमें 2 kg चावल है और कीमत ₹60 है।', hear: [/किलो|kilo/i, /रुपय|रुपए|rupee|₹/i] },
  { name: 'mixed-message-button', whole: true,
    md: '**4 kg = 4000 g**\nSo 4000 g + 500 g = 4500 g.\n**हिंदी में:** 4 kg में 4000 g होते हैं।',
    // a hi-IN clip comes back in Devanagari even where the voice spoke English: प्लस = "plus"
    hear: [/plus|\+|प्लस/i, /4500|four thousand five hundred/i, /किलो|kilo/i] },
];

// Same path as voice mode: stream-cut sentences, normalize each, chunk,
// then pick the voice per chunk exactly like /api/tts does.
function pipeline(md: string, whole = false): { text: string; lang: 'hi-IN' | 'en-IN' }[] {
  const cut = new SentenceCutter();
  const sentences: string[] = [];
  if (whole) sentences.push(md);
  else {
    for (let i = 0; i < md.length; i += 7) sentences.push(...cut.feed(md.slice(i, i + 7)));
    sentences.push(...cut.flush());
  }
  return sentences.flatMap(s => splitSpeakable(toSpeakable(s))).map(chunk => {
    const lang = /[ऀ-ॿ]/.test(chunk) ? 'hi-IN' as const : 'en-IN' as const;
    return { text: lang === 'hi-IN' ? englishNumbersToWords(chunk) : chunk, lang };
  });
}

async function main() {
  mkdirSync('listen-check', { recursive: true });
  let fails = 0;
  for (const c of CASES) {
    const chunks = pipeline(c.md, c.whole);
    const heard: string[] = [];
    for (const [i, ch] of chunks.entries()) {
      const b64 = await textToSpeech(ch.text, ch.lang);
      const wav = Buffer.from(b64, 'base64');
      writeFileSync(`listen-check/${c.name}${chunks.length > 1 ? '-' + i : ''}.mp3`, wav);
      heard.push(await speechToText(new Blob([wav], { type: 'audio/mpeg' })));
    }
    const transcript = heard.join(' ');
    const missing = c.hear.filter(r => !r.test(transcript));
    if (missing.length) fails++;
    console.log(`${missing.length ? 'MISS' : 'OK  '}  ${c.name}`);
    console.log(`      sent:  ${chunks.map(ch => `[${ch.lang}] ${ch.text.replace(/\n/g, ' / ')}`).join(' | ')}`);
    console.log(`      heard: ${transcript}`);
    if (missing.length) console.log(`      missing: ${missing.join(', ')}`);
  }
  console.log(`\n${CASES.length} cases, ${fails} with something not heard`);
  process.exit(fails ? 1 : 0);
}
main();
