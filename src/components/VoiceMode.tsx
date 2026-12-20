'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { SpeechQueue } from '@/lib/speechQueue';
import { SentenceCutter } from '@/lib/chunks';
import { createRecorder, recordedType } from '@/lib/recording';
import { SUBJECTS, type Subject } from '@/lib/subjects';

type Msg = { role: 'user' | 'assistant'; content: string };
type VState = 'idle' | 'listening' | 'thinking' | 'speaking';

const COLORS: Record<VState, [string, string]> = {
  idle: ['#ffb366', '#ff7e5f'],
  listening: ['#5eead4', '#38bdf8'],
  thinking: ['#c4b5fd', '#8b5cf6'],
  speaking: ['#fda4af', '#fb7185'],
};
const STATUS: Record<VState, string> = {
  idle: 'Tap the orb and ask me anything!',
  listening: 'सुन रही हूँ… I’m listening',
  thinking: 'Hmm, let me think…',
  speaking: '',
};
const stripLight = (s: string) => s.replace(/```[\s\S]*?```/g, ' ').replace(/^#{1,6}\s*/gm, '').replace(/[*_`|]/g, '').replace(/\s+/g, ' ').trim();

export default function VoiceMode(props: {
  subject: Subject;
  lang: string;
  msgs: Msg[];
  setMsgs: React.Dispatch<React.SetStateAction<Msg[]>>;
  sessionIdRef: React.MutableRefObject<number | undefined>;
  micStreamRef: React.MutableRefObject<MediaStream | null>;
  onClose: () => void;
}) {
  const { subject, lang, msgs, setMsgs, sessionIdRef, micStreamRef, onClose } = props;
  const [vstate, setVstate] = useState<VState>('idle');
  const [note, setNote] = useState('');                 // transcript quote / error line
  const [sentences, setSentences] = useState<string[]>([]);
  const [active, setActive] = useState(-1);             // sentence being spoken now
  const [svg, setSvg] = useState<string | null>(null);  // the tutor's drawing, if any
  const vstateRef = useRef<VState>('idle');
  const setV = (s: VState) => { vstateRef.current = s; setVstate(s); };

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const queueRef = useRef<SpeechQueue | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const msgsRef = useRef<Msg[]>(msgs);
  msgsRef.current = msgs;
  const listenMeta = useRef({ started: 0, spoke: false, lastLoud: 0 });
  const chunkToSentence = useRef<number[]>([]);
  const activeEl = useRef<HTMLParagraphElement | null>(null);

  if (!queueRef.current) {
    const q = new SpeechQueue();
    q.onState = (s) => {
      if (s === 'playing' && vstateRef.current !== 'listening') setV('speaking');
      if (s === 'ended' && vstateRef.current === 'speaking') {
        setActive(-1);
        setTimeout(() => { if (vstateRef.current === 'speaking') startListening(); }, 500);
      }
    };
    q.onChunk = (ci) => setActive(chunkToSentence.current[ci] ?? -1);
    queueRef.current = q;
  }

  useEffect(() => {   // karaoke auto-scroll
    activeEl.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [active]);

  const ensureAnalyser = useCallback(async () => {
    if (!micStreamRef.current || !micStreamRef.current.active) {
      micStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new Ctx();
      const src = audioCtxRef.current.createMediaStreamSource(micStreamRef.current);
      analyserRef.current = audioCtxRef.current.createAnalyser();
      analyserRef.current.fftSize = 1024;
      src.connect(analyserRef.current);
    }
    await audioCtxRef.current.resume().catch(() => {});
  }, [micStreamRef]);

  const startListening = useCallback(async () => {
    try {
      abortRef.current?.abort(); queueRef.current?.stop();
      await ensureAnalyser();
      const r = createRecorder(micStreamRef.current!);
      const chunks: Blob[] = [];
      r.ondataavailable = e => chunks.push(e.data);
      r.onstop = async () => {
        if (vstateRef.current !== 'listening') return;
        setV('thinking');
        const fd = new FormData();
        fd.append('audio', new Blob(chunks, { type: recordedType(r) }));
        const res = await fetch('/api/stt', { method: 'POST', body: fd }).catch(() => null);
        const transcript: string = res?.ok ? (await res.json()).transcript ?? '' : '';
        if (!transcript.trim()) { setNote('I didn’t catch that — tap and try again!'); setV('idle'); return; }
        setNote(`“${transcript}”`);
        runChat(transcript);
      };
      recRef.current = r;
      listenMeta.current = { started: performance.now(), spoke: false, lastLoud: 0 };
      r.start();
      setNote(''); setSentences([]); setActive(-1); setV('listening');
    } catch { setNote('Mic not available — check permission.'); setV('idle'); }
  }, [ensureAnalyser, micStreamRef]);   // eslint-disable-line react-hooks/exhaustive-deps

  const runChat = useCallback(async (userText: string) => {
    const history = [...msgsRef.current, { role: 'user' as const, content: userText }];
    setMsgs([...history, { role: 'assistant', content: '' }]);
    const q = queueRef.current!; q.stop();
    chunkToSentence.current = [];
    setSentences([]); setActive(-1); setSvg(null);
    const cutter = new SentenceCutter();
    let sIdx = 0;
    const speakSentence = (s: string) => {
      if (/```|<\/?svg|<\/?circle|<\/?rect|<\/?path|<\/?text/i.test(s)) return; // drawings are seen, never spoken
      const shown = stripLight(s);
      const mine = sIdx++;
      if (shown) setSentences(prev => [...prev, shown]);
      q.addText(s).forEach(ci => { chunkToSentence.current[ci] = mine; });
    };
    const ac = new AbortController(); abortRef.current = ac;
    try {
      const r = await fetch('/api/chat', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: ac.signal,
        body: JSON.stringify({ subject, history, sessionId: sessionIdRef.current, voiceUsed: true, language: lang }),
      });
      if (!r.ok || !r.body) { setNote('Oops — try again!'); setV('idle'); return; }
      sessionIdRef.current = Number(r.headers.get('x-session-id')) || sessionIdRef.current;
      const reader = r.body.getReader(); const dec = new TextDecoder();
      let acc = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const delta = dec.decode(value, { stream: true });
        acc += delta;
        setMsgs(m => [...m.slice(0, -1), { role: 'assistant', content: acc }]);
        const draw = acc.match(/```svg\s*([\s\S]*?)```/);   // show the drawing once its fence closes
        if (draw && draw[1].trim().startsWith('<svg')) setSvg(`data:image/svg+xml;utf8,${encodeURIComponent(draw[1])}`);
        const reused = acc.match(/\[\[draw:(\d+)\]\]/);      // or pull a saved one from the library
        if (reused) setSvg(`/api/illustration?id=${reused[1]}`);
        cutter.feed(delta).forEach(speakSentence);
      }
      cutter.flush().forEach(speakSentence);
      q.close();
    } catch { /* aborted by interrupt — fine */ }
  }, [subject, lang, sessionIdRef, setMsgs]);

  const onOrb = useCallback(() => {
    const s = vstateRef.current;
    if (s === 'idle') startListening();
    else if (s === 'listening') { if (recRef.current?.state === 'recording') recRef.current.stop(); }
    else if (s === 'thinking') { abortRef.current?.abort(); queueRef.current?.stop(); setV('idle'); }
    else if (s === 'speaking') { abortRef.current?.abort(); queueRef.current?.stop(); startListening(); }
  }, [startListening]);

  // ---- orb rendering + silence detection ----
  useEffect(() => {
    const cvs = canvasRef.current!; const ctx = cvs.getContext('2d')!;
    let raf = 0; const t0 = performance.now();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const levels = new Uint8Array(1024);
    const size = () => { const s = cvs.clientWidth * devicePixelRatio; cvs.width = cvs.height = s; };
    size(); addEventListener('resize', size);

    const blob = (cx: number, cy: number, r: number, t: number, wob: number, spikes: number) => {
      ctx.beginPath();
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 64) {
        const w = 1 + wob * (Math.sin(a * 3 + t * 1.3) * 0.5 + Math.sin(a * spikes - t * 2.1) * 0.5);
        const x = cx + Math.cos(a) * r * w, y = cy + Math.sin(a) * r * w;
        a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const W = cvs.width, cx = W / 2, cy = W / 2, R = W * 0.3;
      const t = reduced ? 0 : (now - t0) / 1000;
      const s = vstateRef.current;
      const [c1, c2] = COLORS[s];
      ctx.clearRect(0, 0, W, W);

      let rms = 0;
      if (s === 'listening' && analyserRef.current) {
        analyserRef.current.getByteTimeDomainData(levels);
        let sum = 0;
        for (let i = 0; i < levels.length; i++) { const d = (levels[i] - 128) / 128; sum += d * d; }
        rms = Math.sqrt(sum / levels.length);
        const m = listenMeta.current;
        if (rms > 0.045) { m.spoke = true; m.lastLoud = now; }
        const tooLong = now - m.started > 15000;
        const wentQuiet = m.spoke && now - m.lastLoud > 1400;
        if ((tooLong || wentQuiet) && recRef.current?.state === 'recording') recRef.current.stop();
      }

      let r = R, wob = 0.015, glow = 0.55;
      if (s === 'idle') r = R * (1 + 0.035 * Math.sin(t * 1.4));
      if (s === 'listening') { r = R * (0.92 + Math.min(0.15, rms * 1.2)); wob = 0.03; glow = 0.75; }
      if (s === 'thinking') { r = R * 0.9; wob = 0.10; glow = 0.65; }
      if (s === 'speaking') {
        const a = reduced ? 0.5 : 0.35 + 0.65 * Math.abs(Math.sin(t * 2.1) * Math.sin(t * 3.7) * Math.sin(t * 0.9));
        r = R * (0.92 + 0.14 * a); wob = 0.05 + 0.06 * a; glow = 0.6 + 0.4 * a;
      }

      const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.1);
      halo.addColorStop(0, c2 + '55'); halo.addColorStop(1, '#0000');
      ctx.fillStyle = halo; ctx.globalAlpha = glow; ctx.fillRect(0, 0, W, W); ctx.globalAlpha = 1;

      const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.25);
      g.addColorStop(0, '#ffffffee'); g.addColorStop(0.25, c1); g.addColorStop(1, c2);
      blob(cx, cy, r, t, wob, s === 'thinking' ? 7 : 5);
      ctx.fillStyle = g; ctx.fill();

      if (s === 'listening' && analyserRef.current) {
        ctx.save(); blob(cx, cy, r, t, wob, 5); ctx.clip();
        ctx.strokeStyle = '#ffffffdd'; ctx.lineWidth = Math.max(2, W * 0.006); ctx.lineCap = 'round';
        const bars = 24, span = r * 1.5, step = span / bars, win = Math.floor(levels.length / bars);
        for (let i = 0; i < bars; i++) {
          let s2 = 0;
          for (let j = 0; j < win; j++) { const d = (levels[i * win + j] - 128) / 128; s2 += d * d; }
          const lvl = Math.sqrt(s2 / win);
          const env = Math.cos(((i / (bars - 1)) - 0.5) * Math.PI);
          const h = r * env * Math.min(0.5, 0.06 + lvl * 3.5);
          const x = cx - span / 2 + i * step + step / 2;
          ctx.beginPath(); ctx.moveTo(x, cy - h); ctx.lineTo(x, cy + h); ctx.stroke();
        }
        ctx.restore();
      }
      if (s === 'thinking' && !reduced) {
        for (let i = 0; i < 3; i++) {
          const a = t * 1.8 + i * (Math.PI * 2 / 3);
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35 * 0.45, W * 0.012, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffffcc'; ctx.fill();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', size); };
  }, []);

  useEffect(() => () => {
    abortRef.current?.abort();
    queueRef.current?.stop();
    if (recRef.current?.state === 'recording') recRef.current.stop();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center text-[#f6ecff]"
      style={{ background: 'radial-gradient(120% 90% at 50% 30%, #2a1b4d 0%, #1a1230 60%)' }}>
      <header className="w-full max-w-6xl flex items-center gap-3 p-4">
        <button onClick={onClose} className="text-2xl" aria-label="Back to chat">✕</button>
        <span className="font-bold">{SUBJECTS[subject].emoji} {SUBJECTS[subject].title}</span>
        <span className="ml-auto text-xs bg-white/10 rounded-full px-3 py-1 text-[#b9a8d8]">voice</span>
      </header>

      {/* phone: stacked · desktop: centered orb until there's a transcript, then orb left / text right */}
      <div className={`w-full max-w-6xl flex-1 min-h-0 flex flex-col lg:flex-row lg:items-center lg:gap-10 px-4 ${sentences.length || note ? '' : 'lg:justify-center'}`}>
        <div className={`flex flex-col items-center transition-all duration-500 ${sentences.length || note ? 'lg:w-1/2 lg:shrink-0' : ''}`}>
          <p className="min-h-7 px-6 text-center text-lg lg:text-xl font-bold"
            style={{ color: vstate === 'idle' ? undefined : COLORS[vstate][0] }}>
            {STATUS[vstate]}
          </p>
          <button onClick={onOrb} aria-label="Tap to talk"
            className="relative w-[min(78vw,300px)] lg:w-[min(38vw,420px)] aspect-square shrink-0 my-2 touch-none select-none"
            onContextMenu={e => e.preventDefault()}>
            <canvas ref={canvasRef} className="w-full h-full" />
          </button>
          {note && <p className="px-6 pb-2 text-center italic text-[#b9a8d8]">{note}</p>}
        </div>

        <div className={`flex-1 min-h-0 w-full lg:max-h-[70vh] overflow-y-auto px-2 pb-3 text-center lg:text-left ${sentences.length || note ? '' : 'hidden lg:hidden'}`}>
          {svg && (
            <img alt="drawing" className="mx-auto lg:mx-0 my-3 max-w-full max-h-52 rounded-2xl bg-white/95 p-2"
              src={svg} />
          )}
          {sentences.map((s, i) => (
            <p key={i} ref={i === active ? activeEl : undefined}
              className={`my-2 text-[17px] lg:text-[19px] leading-relaxed rounded-xl px-3 py-1 transition-colors duration-300 ${
                i === active ? 'bg-white/10 text-white font-semibold'
                : i < (active === -1 ? sentences.length : active) ? 'text-[#b9a8d8]'
                : 'text-[#7a6a9d]'}`}>
              {s}
            </p>
          ))}
        </div>
      </div>

      <p className="pb-5 text-xs text-[#b9a8d8]">tap = talk · tap while she speaks = interrupt · ✕ to read the chat</p>
    </div>
  );
}
