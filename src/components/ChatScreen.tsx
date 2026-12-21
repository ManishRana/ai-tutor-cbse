'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { SpeechQueue } from '@/lib/speechQueue';
import { createRecorder, recordedType } from '@/lib/recording';
import { SUBJECTS, type Subject } from '@/lib/subjects';
import VoiceMode from '@/components/VoiceMode';

type Msg = { role: 'user' | 'assistant'; content: string; uploadId?: number };
type Chapter = { chapter: string; title: string };
type Lang = 'both' | 'english' | 'hindi';

// Shrink camera photos before upload: phones produce 3-12MB originals;
// ~1280px JPEG is plenty for the model to read a worksheet.
async function compressImage(file: File): Promise<{ blob: Blob; preview: string }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise(res => c.toBlob(b => res(b!), 'image/jpeg', 0.8));
  return { blob, preview: c.toDataURL('image/jpeg', 0.5) };
}

// ```svg fences become real drawings — rendered via <img>, where SVG cannot
// run scripts, so the model's drawings are safe by construction.
const mdComponents = {
  code(props: React.HTMLAttributes<HTMLElement> & { className?: string }) {
    const { className, children } = props;
    const txt = String(children ?? '');
    if (/language-svg/.test(className ?? '') && txt.trim().startsWith('<svg')) {
      return <img alt="drawing" className="mx-auto my-2 max-w-full max-h-56"
        src={`data:image/svg+xml;utf8,${encodeURIComponent(txt)}`} />;
    }
    return <code className={className}>{children}</code>;
  },
};

// saved-drawing markers become images served from the library
const withDrawings = (md: string) =>
  md.replace(/\[\[draw:(\d+)\]\]/g, '\n\n![drawing](/api/illustration?id=$1)\n\n');

const LANGS: { id: Lang; label: string }[] = [
  { id: 'both', label: 'English + हिंदी' },
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'हिंदी' },
];

export default function ChatScreen({ subject }: { subject: Subject }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [sttBusy, setSttBusy] = useState(false);
  const [voiceErr, setVoiceErr] = useState(false);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [focus, setFocus] = useState<string>('');
  const [lang, setLang] = useState<Lang>('both');
  const [speakState, setSpeakState] = useState<{ idx: number; phase: 'loading' | 'playing' | 'paused' | 'ended' } | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [photo, setPhoto] = useState<{ id: number; preview: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const sessionId = useRef<number | undefined>(undefined);
  const voiceUsed = useRef(false);
  const rec = useRef<MediaRecorder | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const queues = useRef<Map<number, SpeechQueue>>(new Map());
  const activeSpeak = useRef<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/chapters?subject=${subject}`).then(r => r.json()).then(setChapters).catch(() => {});
    try { const saved = localStorage.getItem('tutor_lang') as Lang | null; if (saved && ['both','english','hindi'].includes(saved)) setLang(saved); } catch {}
    const end = () => { if (sessionId.current) navigator.sendBeacon('/api/session/end', JSON.stringify({ sessionId: sessionId.current })); };
    window.addEventListener('pagehide', end);
    const qs = queues.current;
    return () => {
      window.removeEventListener('pagehide', end); end();
      micStream.current?.getTracks().forEach(t => t.stop()); // release mic on leave
      qs.forEach(q => q.stop()); qs.clear();                 // stop any audio on leave
    };
  }, [subject]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  function pickLang(l: Lang) {
    setLang(l);
    try { localStorage.setItem('tutor_lang', l); } catch {}
  }

  const replaceLast = (m: Msg[], content: string): Msg[] => [...m.slice(0, -1), { role: 'assistant', content }];

  async function onPhotoPicked(file: File | undefined) {
    if (!file || photoBusy) return;
    setPhotoBusy(true);
    try {
      const { blob, preview } = await compressImage(file);
      const fd = new FormData();
      fd.append('photo', blob, 'homework.jpg');
      const r = await fetch('/api/homework', { method: 'POST', body: fd });
      if (r.ok) { const { id } = await r.json(); setPhoto({ id, preview }); }
    } catch { /* picker cancelled or compress failed — nothing to do */ }
    finally { setPhotoBusy(false); if (fileInput.current) fileInput.current.value = ''; }
  }

  async function send(text: string) {
    const content = text.trim();
    if ((!content && !photo) || busy) return;
    setBusy(true); setInput('');
    const history = [...msgs, { role: 'user' as const, content, ...(photo ? { uploadId: photo.id } : {}) }];
    setPhoto(null);
    setMsgs([...history, { role: 'assistant', content: '' }]);
    try {
      const r = await fetch('/api/chat', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subject, history, sessionId: sessionId.current, chapterFocus: focus || undefined, voiceUsed: voiceUsed.current, language: lang }),
      });
      if (r.status === 429) { setMsgs(m => replaceLast(m, "That's lots of learning for today! Come back tomorrow 🌙")); return; }
      if (!r.ok || !r.body) { setMsgs(m => replaceLast(m, 'Oops, something went wrong — try again!')); return; }
      sessionId.current = Number(r.headers.get('x-session-id')) || sessionId.current;
      const reader = r.body.getReader(); const dec = new TextDecoder();
      let acc = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs(m => replaceLast(m, acc));
      }
    } finally { setBusy(false); voiceUsed.current = false; }
  }

  async function micDown(e: React.PointerEvent) {
    e.preventDefault();
    if (sttBusy || recording) return;
    try {
      // Acquire the stream once and keep it: first press pays the permission
      // cost, every later press starts instantly.
      if (!micStream.current || !micStream.current.active) {
        micStream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      const r = createRecorder(micStream.current);
      const chunks: Blob[] = [];
      r.ondataavailable = ev => chunks.push(ev.data);
      r.onstop = async () => {
        setRecording(false);
        setSttBusy(true);
        try {
          const fd = new FormData();
          fd.append('audio', new Blob(chunks, { type: recordedType(r) }));
          const res = await fetch('/api/stt', { method: 'POST', body: fd }).catch(() => null);
          if (res?.ok) {
            const { transcript } = await res.json();
            if (transcript) { setInput(transcript); voiceUsed.current = true; }
            setVoiceErr(false);
          } else setVoiceErr(true);
        } finally { setSttBusy(false); }
      };
      rec.current = r; r.start(); setRecording(true);
    } catch { setRecording(false); setVoiceErr(true); }
  }
  const micUp = () => { if (rec.current?.state === 'recording') rec.current.stop(); };

  // One voice at a time, now CHUNKED: audio starts after the first sentence
  // or two instead of the whole answer. Per message: 🔊 play → ⏸️ pause →
  // ▶️ resume → 🔁 replay (chunks cached, replay is instant).
  function speak(text: string, idx: number) {
    const cur = speakState;
    const existing = queues.current.get(idx);
    if (cur?.idx === idx && existing) {
      if (cur.phase === 'loading') return;                // ignore taps mid-fetch
      if (cur.phase === 'playing') { existing.pause(); return; }
      if (cur.phase === 'paused') { existing.resume(); return; }
      if (cur.phase === 'ended') { existing.restart(); return; }
      return;
    }
    if (cur) queues.current.get(cur.idx)?.pause();        // switching: pause the old one
    activeSpeak.current = idx;
    let q = existing;
    if (!q) {
      q = new SpeechQueue();
      queues.current.set(idx, q);
      q.onState = (s) => {
        if (activeSpeak.current !== idx) return;          // stale queue updates ignored
        if (s === 'idle') { setSpeakState(p => (p?.idx === idx ? null : p)); return; }
        setSpeakState({ idx, phase: s as 'loading' | 'playing' | 'paused' | 'ended' });
      };
      q.addText(text);
      q.close();
    } else if (q.current === 'paused') q.resume();
    else q.restart();
  }

  const speakIcon = (i: number) => {
    if (speakState?.idx !== i) return '🔊';
    return { loading: '⏳', playing: '⏸️', paused: '▶️', ended: '🔁' }[speakState.phase];
  };

  const meta = SUBJECTS[subject];
  const grad = meta.grad;
  return (
    <main className="min-h-dvh flex flex-col bg-[#EEF4FF] text-[#1E2A4A]">
      <header className="flex items-center gap-3 p-3 bg-white shadow-sm">
        <Link href="/" aria-label="Back home" className="text-2xl w-9 h-9 grid place-items-center rounded-full hover:bg-[#EEF4FF]">←</Link>
        <h1 className="font-display font-bold text-lg">{meta.emoji} {meta.title}</h1>
        <div className="ml-auto flex items-center gap-1">
          {LANGS.map(l => (
            <button key={l.id} onClick={() => pickLang(l.id)}
              className={`rounded-full px-2.5 py-1 text-xs border transition-colors ${lang === l.id ? `bg-gradient-to-br ${grad} text-white border-transparent` : 'bg-white text-[#5A6B94] border-[#BFD4FF]'}`}>
              {l.label}
            </button>
          ))}
          <button onClick={() => setVoiceOpen(true)} aria-label="Talk to your tutor"
            className="ml-1 w-9 h-9 rounded-full shrink-0 shadow active:scale-95"
            style={{ background: 'radial-gradient(circle at 35% 30%, #ffffffcc, #ffb366 45%, #fb7185)' }} />
        </div>
      </header>
      {voiceOpen && (
        <VoiceMode subject={subject} lang={lang} msgs={msgs} setMsgs={setMsgs}
          sessionIdRef={sessionId} micStreamRef={micStream} onClose={() => setVoiceOpen(false)} />
      )}
      {chapters.length > 0 && (
        <div className="flex gap-2 overflow-x-auto p-2">
          {chapters.map(c => (
            <button key={c.chapter} onClick={() => setFocus(f => f === c.chapter ? '' : c.chapter)}
              className={`whitespace-nowrap rounded-full px-3 py-1 text-sm border transition-colors ${focus === c.chapter ? `bg-gradient-to-br ${grad} text-white border-transparent shadow-sm` : 'bg-white text-[#5A6B94] border-[#BFD4FF]'}`}>
              {c.title}
            </button>
          ))}
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {msgs.length === 0 && (
          <div className="text-center mt-12 font-display">
            <div className="emoji-bob text-5xl mb-3">{meta.emoji}</div>
            <p className="text-lg text-[#5A6B94]">Ask me anything, or hold the mic and speak! 🎤</p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`max-w-[85%] p-3 ${m.role === 'user'
            ? `ml-auto rounded-3xl rounded-br-lg bg-gradient-to-br ${grad} text-white shadow-md whitespace-pre-wrap`
            : 'rounded-3xl rounded-bl-lg bg-white shadow-md shadow-blue-900/5'}`}>
            {m.role === 'user' && m.uploadId && (
              <img alt="homework photo" src={`/api/upload?id=${m.uploadId}`} className="rounded-xl max-h-40 mb-1" />
            )}
            {m.role === 'assistant'
              ? (m.content
                  ? <div className="prose-sm [&_h1]:text-base [&_h2]:text-base [&_h3]:text-base [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-bold [&_p]:my-1 [&_ul]:my-1 [&_ul]:pl-5 [&_ul]:list-disc [&_li]:my-0.5 [&_pre]:bg-[#F6F9FF] [&_pre]:rounded [&_pre]:p-2 [&_table]:my-2 [&_table]:border-collapse [&_th]:border [&_th]:border-[#BFD4FF] [&_th]:bg-[#EEF4FF] [&_th]:px-2.5 [&_th]:py-1 [&_td]:border [&_td]:border-[#D6E3FF] [&_td]:px-2.5 [&_td]:py-1 [&_td]:text-center [&_th]:text-center [&_img]:max-h-56 [&_img]:mx-auto"><ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>{withDrawings(m.content)}</ReactMarkdown></div>
                  : '…')
              : m.content}
            {m.role === 'assistant' && m.content && !busy && (
              <button onClick={() => speak(m.content, i)} className="block mt-1 text-xl"
                aria-label="Play or pause">{speakIcon(i)}</button>
            )}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {voiceErr && <p className="text-center text-xs text-[#5A6B94] pb-1">voice unavailable right now — typing works!</p>}
      {sttBusy && <p className="text-center text-xs text-[#5A6B94] pb-1 animate-pulse">✨ turning your voice into words…</p>}
      {photo && (
        <div className="flex items-center gap-2 px-3 pb-1">
          <img alt="homework to send" src={photo.preview} className="h-14 rounded-lg border-2 border-[#BFD4FF]" />
          <span className="text-sm text-[#5A6B94]">photo ready — ask your question and send!</span>
          <button onClick={() => setPhoto(null)} className="ml-auto text-xl" aria-label="Remove photo">✕</button>
        </div>
      )}
      <footer className="flex gap-2 p-3 bg-white shadow-inner">
        <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden
          onChange={e => onPhotoPicked(e.target.files?.[0])} />
        <button onClick={() => fileInput.current?.click()} disabled={photoBusy}
          className={`text-2xl rounded-full w-14 h-14 shrink-0 bg-[#E3EDFF] active:scale-95 ${photoBusy ? 'opacity-60' : ''}`}
          aria-label="Photograph your homework">{photoBusy ? '⏳' : '📷'}</button>
        <button onPointerDown={micDown} onPointerUp={micUp} onPointerLeave={micUp}
          onContextMenu={e => e.preventDefault()} disabled={sttBusy}
          className={`text-2xl rounded-full w-14 h-14 shrink-0 touch-none select-none transition-transform ${recording ? 'bg-red-500 animate-pulse scale-110' : sttBusy ? 'bg-[#E3EDFF] opacity-60' : 'bg-[#FFE2A8] active:scale-95'}`}
          aria-label="Hold to talk">{sttBusy ? '⏳' : '🎤'}</button>
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send(input)}
          placeholder={recording ? 'Listening…' : sttBusy ? 'One moment…' : 'Type here…'}
          className="flex-1 min-w-0 border-2 border-[#BFD4FF] focus:border-sky-400 outline-none rounded-full px-4 text-lg bg-[#F6F9FF] placeholder:text-[#9FB2D8]" />
        <button onClick={() => send(input)} disabled={busy}
          className={`bg-gradient-to-br ${grad} text-white rounded-full w-14 h-14 shrink-0 text-xl font-bold shadow-lg disabled:opacity-50 active:scale-95`}
          aria-label="Send">➤</button>
      </footer>
    </main>
  );
}
