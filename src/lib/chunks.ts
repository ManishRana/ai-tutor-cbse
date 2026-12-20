// Text chunking for low-latency TTS.
//
// splitSpeakable: takes toSpeakable() output (one sentence per line) and
// groups lines into chunks under maxLen, so the first chunk can be
// synthesized and playing while the rest are still being fetched.
export function splitSpeakable(text: string, maxLen = 220): string[] {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = '';
  const push = () => { if (cur) { chunks.push(cur); cur = ''; } };
  for (const line of lines) {
    if (line.length > maxLen) {
      push();
      // oversized single sentence: split at commas, then hard-wrap
      let rest = line;
      while (rest.length > maxLen) {
        const cut = rest.lastIndexOf(',', maxLen);
        const at = cut > maxLen * 0.3 ? cut + 1 : maxLen;
        chunks.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      if (rest) cur = rest;
      continue;
    }
    if (cur && cur.length + 1 + line.length > maxLen) push();
    cur = cur ? `${cur}\n${line}` : line;
  }
  push();
  return chunks;
}

// SentenceCutter: feed it streaming text deltas; it returns raw sentences
// as soon as they complete, so voice mode can speak sentence 1 while the
// model is still writing sentence 3. Lines without terminal punctuation
// (table rows, headings) stay buffered until flush().
// A dot after one of these is not a sentence end ("Rs. 60" must stay whole
// so the rupee rule sees the amount). "No." and "etc." are left out: they
// often really do end a sentence.
const ABBREV = /(?:^|[\s(])(?:Rs|e\.g|i\.e|Dr|Mr|Mrs|Ms|vs)\.$/i;

export class SentenceCutter {
  private buf = '';

  feed(delta: string): string[] {
    this.buf += delta;
    const out: string[] = [];
    // sentence end: . ! ? or Hindi danda, followed by whitespace —
    // but not a decimal point (digit.digit)
    const re = /([.!?।])(\s+)/g;
    let last = 0; let m: RegExpExecArray | null;
    while ((m = re.exec(this.buf)) !== null) {
      const end = m.index + 1;
      const before = this.buf[m.index - 1] ?? '';
      const after = this.buf[m.index + m[0].length] ?? '';
      if (m[1] === '.' && /\d/.test(before) && /\d/.test(after)) continue; // 2.5
      if (m[1] === '.' && ABBREV.test(this.buf.slice(0, end))) continue;  // Rs. 60
      const sentence = this.buf.slice(last, end).trim();
      if (sentence) out.push(sentence);
      last = m.index + m[0].length;
    }
    this.buf = this.buf.slice(last);
    return out;
  }

  flush(): string[] {
    const rest = this.buf.trim();
    this.buf = '';
    return rest ? [rest] : [];
  }
}
