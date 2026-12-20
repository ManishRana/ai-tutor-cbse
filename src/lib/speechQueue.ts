import { toSpeakable } from './speakable';
import { splitSpeakable } from './chunks';

export type QueueState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended';

// Chunked TTS playback: text goes in (all at once, or sentence by sentence
// while the model streams), small chunks are synthesized ahead of playback,
// and audio starts after the FIRST chunk instead of the whole answer.
export class SpeechQueue {
  onState?: (s: QueueState) => void;
  onChunk?: (index: number) => void;   // fires when chunk `index` starts playing
  private chunks: string[] = [];
  private fetched: (Promise<HTMLAudioElement | null> | undefined)[] = [];
  private i = 0;
  private cur: HTMLAudioElement | null = null;
  private closed = false;
  private pumping = false;
  private gen = 0;
  private release: (() => void) | null = null;
  private state: QueueState = 'idle';

  private set(s: QueueState) { if (s !== this.state) { this.state = s; this.onState?.(s); } }
  get current(): QueueState { return this.state; }

  addText(raw: string): number[] {
    const sp = toSpeakable(raw);
    if (!sp) return [];
    const start = this.chunks.length;
    this.chunks.push(...splitSpeakable(sp));
    const ids = Array.from({ length: this.chunks.length - start }, (_, k) => start + k);
    void this.pump();
    return ids;                        // callers map chunks back to their sentences
  }
  close() { this.closed = true; void this.pump(); }

  stop() {
    this.gen++; this.cur?.pause(); this.cur = null; this.release?.();
    this.chunks = []; this.fetched = []; this.i = 0;
    this.closed = false; this.pumping = false;
    this.set('idle');
  }
  pause() { if (this.state === 'playing' && this.cur) { this.cur.pause(); this.set('paused'); } }
  resume() { if (this.state === 'paused' && this.cur) { void this.cur.play().catch(() => {}); this.set('playing'); } }
  restart() { // replay from the top; synthesized audio is already cached
    this.gen++; this.cur?.pause(); this.cur = null; this.release?.();
    this.i = 0; this.pumping = false;
    void this.pump();
  }

  private ensure(j: number) {
    if (j >= this.chunks.length || this.fetched[j]) return;
    this.fetched[j] = (async () => {
      try {
        const r = await fetch('/api/tts', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: this.chunks[j] }),
        });
        if (!r.ok) return null;
        const { audio, mime } = await r.json();
        return audio ? new Audio(`data:${mime ?? 'audio/wav'};base64,${audio}`) : null;
      } catch { return null; }
    })();
  }

  private async pump() {
    if (this.pumping) return;
    this.pumping = true;
    const gen = ++this.gen;
    while (gen === this.gen) {
      if (this.i >= this.chunks.length) {
        if (this.closed) { this.set(this.chunks.length ? 'ended' : 'idle'); }
        else this.set('loading');                  // waiting for more streamed text
        break;
      }
      this.ensure(this.i); this.ensure(this.i + 1);
      if (this.state !== 'playing') this.set('loading');
      const a = await this.fetched[this.i]!;
      if (gen !== this.gen) return;
      if (a) {
        this.cur = a; a.currentTime = 0;
        this.onChunk?.(this.i);
        this.set('playing');
        this.ensure(this.i + 1);                   // prefetch next while this plays
        await new Promise<void>(res => {
          this.release = res;
          a.onended = () => res(); a.onerror = () => res();
          a.play().catch(() => res());
        });
        this.release = null;
        if (gen !== this.gen) return;
      }
      this.i++;
    }
    if (gen === this.gen) this.pumping = false;
  }
}
