// Converts the tutor's markdown answer into clean speakable text for TTS.
// Jobs: (1) strip markdown/emoji so the voice never says "hashtag",
// (2) math symbols -> English words so equations are spoken in English
// even inside Hindi sentences, (3) insert real pause points: newlines at
// sentence ends, and sentence breaks for arrows / standalone dashes.
// Place-value column abbreviations, expanded only inside tables where they
// are unambiguous (bare "T"/"O" in prose must never be touched).
const PLACE_NAMES: Record<string, string> = {
  TTh: 'ten thousands', Th: 'thousands', H: 'hundreds', T: 'tens', O: 'ones',
  L: 'lakhs', TL: 'ten lakhs', Cr: 'crores', C: 'crores',
};

// "| 8 | 6 | 4 |" under "| TTh | Th | H |" -> "8 ten thousands, 6 thousands, 4 hundreds"
function speakTable(lines: string[]): string {
  const rows = lines
    .map(l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim()))
    .filter(r => !r.every(c => /^:?-{2,}:?$/.test(c)));   // drop |---| separator rows
  if (rows.length === 0) return '';
  const header = rows[0].map(c => PLACE_NAMES[c] ?? c);
  if (rows.length === 1) return header.join(', ');
  return rows.slice(1)
    .map(r => r.map((c, i) => (header[i] ? `${c} ${header[i]}` : c)).join(', '))
    .join('.\n');
}

const UNIT_ABBR = 'km|kg|cm|mm|ml|mL|m|g|l|L';
const NUM = String.raw`\d+(?:,\d+)*(?:\.\d+)?`;   // a comma only counts when a digit follows

// An operator that fires only after a number, optionally with a unit, and
// only within one line: "5 + 3" and "4000 g + 500 g", never "roti - chawal",
// and never a "- " list bullet that starts the next line.
const AFTER_QTY = (op: string) =>
  new RegExp(String.raw`(?<=\d(?: ?(?:${UNIT_ABBR})\b)?)[ \t]*` + op + String.raw`[ \t]*(?=\d)`, 'g');

export function toSpeakable(md: string): string {
  let t = md;
  t = t.replace(/\[\[draw:\d+\]\]/g, ' ');          // drawing-reuse markers are visual only
  t = t.replace(/```[\s\S]*?```/g, ' ');            // code blocks (incl. ascii pictures)

  // markdown tables -> mathematical speech (before pipes get stripped)
  {
    const out: string[] = [];
    let tbl: string[] = [];
    const flush = () => { if (tbl.length) { out.push(speakTable(tbl)); tbl = []; } };
    for (const line of t.split('\n')) {
      if ((line.match(/\|/g) ?? []).length >= 2) tbl.push(line);
      else { flush(); out.push(line); }
    }
    flush();
    t = out.join('\n');
  }

  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');    // links -> label
  t = t.replace(/^#{1,6}\s*/gm, '');                // headings

  // arrows -> sentence break (longer pause). Before md-glyph strip and math,
  // so '->' and '=>' don't fall into the minus/equals rules.
  t = t.replace(/\s*(?:→|⇒|⟶|➔|➝|->|=>)\s*/g, '.\n');

  // comparisons before the md-glyph strip, which would eat '>' as a blockquote
  t = t.replace(/\s*≠\s*/g, ' is not equal to ');
  t = t.replace(/\s*≥\s*/g, ' is greater than or equal to ');
  t = t.replace(/\s*≤\s*/g, ' is less than or equal to ');
  t = t.replace(AFTER_QTY('>'), ' is greater than ');
  t = t.replace(AFTER_QTY('<'), ' is less than ');
  // a yes/no question already has its verb: "Is 5 > 3?" -> "Is 5 greater than 3?"
  t = t.replace(/\b(Is|Are)\b([^.!?\n]*?) is (greater|less|not equal)(?=[^.!?\n]*\?)/g, '$1$2 $3');

  // "Rs. 45" -> "₹45" now, before sentence splitting turns "Rs." into a full stop
  t = t.replace(/\bRs\.?\s*(?=\d)/g, '₹');

  t = t.replace(/[*_`~|>#]/g, '');                  // leftover md glyphs
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{25A0}-\u{25FF}]/gu, ' '); // emoji, arrows, shapes

  // math symbols -> English words (only between digits, so prose hyphens survive)
  t = t.replace(/√\s*(?=\d)/g, 'square root of ');
  t = t.replace(/(?<=\d)²/g, ' squared');
  t = t.replace(/(?<=\d)³/g, ' cubed');
  t = t.replace(/(?<=\d)\s*%/g, ' percent');
  t = t.replace(AFTER_QTY('[×xX]'), ' times ');
  t = t.replace(AFTER_QTY('÷'), ' divided by ');
  t = t.replace(AFTER_QTY(String.raw`\+`), ' plus ');
  t = t.replace(AFTER_QTY('[-−–]'), ' minus ');
  t = t.replace(/(?<![\d/])(\d+)\s+(\d+)\s*\/\s*(\d+)/g, '$1 and $2 by $3'); // mixed number 4 1/2
  t = t.replace(/(?<=\d)\s*\/\s*(?=\d)/g, ' by ');  // 4/5 -> "4 by 5" (Indian style)
  t = t.replace(/\s*=\s*/g, ' equals ');

  // standalone dash between words -> sentence break (digit-minus already handled)
  t = t.replace(/\s+[—–-]\s+/g, '.\n');

  // sentence ends -> newline = a real pause for the TTS voice
  t = t.replace(/([.!?।])[ \t]+/g, '$1\n');

  t = t.replace(/[ \t]*\n[ \t]*/g, '\n');           // tidy around newlines
  t = t.replace(/\n{2,}/g, '\n');                   // collapse blank lines
  t = t.replace(/[ \t]{2,}/g, ' ');                 // collapse spaces
  t = t.replace(/[ \t]+([.,!?:;])/g, '$1');         // no space before punctuation
  t = t.replace(/\n+\./g, '.');                     // stray break-then-dot
  return t.split('\n').map(speakUnitsAndMoney).join('\n').trim();
}

// [English singular, English plural, Hindi]. Indian/British spellings, as in the books.
const UNIT_WORDS: Record<string, [string, string, string]> = {
  km: ['kilometre', 'kilometres', 'किलोमीटर'], m: ['metre', 'metres', 'मीटर'],
  cm: ['centimetre', 'centimetres', 'सेंटीमीटर'], mm: ['millimetre', 'millimetres', 'मिलीमीटर'],
  kg: ['kilogram', 'kilograms', 'किलोग्राम'], g: ['gram', 'grams', 'ग्राम'],
  l: ['litre', 'litres', 'लीटर'], L: ['litre', 'litres', 'लीटर'],
  ml: ['millilitre', 'millilitres', 'मिलीलीटर'], mL: ['millilitre', 'millilitres', 'मिलीलीटर'],
};

// Per sentence line, in that line's language: the voice for a Hindi line
// should say "किलोग्राम"/"रुपये", an English line "kilograms"/"rupees".
// Unit abbreviations only right after a number, so "lakh" and "men" survive.
function speakUnitsAndMoney(line: string): string {
  const hi = /[ऀ-ॿ]/.test(line);
  return line
    .replace(new RegExp(`₹\\s*(${NUM})`, 'g'), (_, n) => `${n} ${hi ? 'रुपये' : 'rupees'}`)
    .replace(new RegExp(`(${NUM})\\s*(${UNIT_ABBR})\\b`, 'g'), (_, n, u) => {
      const [one, many, hindi] = UNIT_WORDS[u];
      return `${n} ${hi ? hindi : n === '1' ? one : many}`;
    });
}

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function intToWords(n: number): string {
  if (n < 20) return UNITS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + UNITS[n % 10] : '');
  if (n < 1000) return UNITS[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + intToWords(n % 100) : '');
  if (n < 100000) return intToWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + intToWords(n % 1000) : '');
  if (n < 10000000) return intToWords(Math.floor(n / 100000)) + ' lakh' + (n % 100000 ? ' ' + intToWords(n % 100000) : '');
  return intToWords(Math.floor(n / 10000000)) + ' crore' + (n % 10000000 ? ' ' + intToWords(n % 10000000) : '');
}

// In a mixed English+Hindi message the TTS voice must be hi-IN (for the
// Hindi lines), but then it reads digits as Hindi numbers everywhere.
// Fix: on lines WITHOUT Devanagari, spell numbers out as English words —
// Bulbul speaks English words in English. Hindi lines keep digits, so the
// Hindi voice reads them in Hindi. (toSpeakable puts one sentence per line.)
export function englishNumbersToWords(text: string): string {
  return text.split('\n').map(line => {
    if (/[ऀ-ॿ]/.test(line)) return line;   // Hindi sentence — leave digits
    return line.replace(new RegExp(NUM, 'g'), (tok) => {
      const [intPart, decPart] = tok.replace(/,/g, '').split('.');
      if (intPart.length > 9) return tok;            // absurdly large — leave as-is
      let words = intToWords(Number(intPart));
      if (decPart !== undefined) words += ' point ' + [...decPart].map(d => UNITS[Number(d)]).join(' ');
      return words;
    });
  }).join('\n');
}
