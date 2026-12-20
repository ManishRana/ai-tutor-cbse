'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Login() {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function go() {
    if (!code.trim() || busy) return;
    setBusy(true);
    setErr('');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
    if (r.ok) { router.push('/'); return; }
    setBusy(false);
    setErr(r.status === 429 ? 'Too many tries — wait a few minutes.' : 'Code not found — check the message we sent you!');
  }
  return (
    <main className="relative min-h-dvh overflow-hidden flex flex-col items-center justify-center gap-7 p-6 bg-[#EEF4FF] text-[#1E2A4A] font-display">
      <span aria-hidden className="absolute left-[8%] top-[12%] text-7xl font-bold text-[#1E2A4A]/5 -rotate-12 select-none">÷</span>
      <span aria-hidden className="absolute right-[10%] top-[20%] text-8xl font-bold text-[#1E2A4A]/5 rotate-6 select-none">अ</span>
      <span aria-hidden className="absolute left-[14%] bottom-[14%] text-8xl font-bold text-[#1E2A4A]/5 rotate-12 select-none">+</span>
      <span aria-hidden className="absolute right-[12%] bottom-[10%] text-7xl font-bold text-[#1E2A4A]/5 -rotate-6 select-none">Zz</span>

      <header className="text-center">
        <h1 className="text-4xl sm:text-5xl font-bold">
          <span className="emoji-bob">📚</span> My Tutor
        </h1>
        <p className="mt-2 text-base sm:text-lg text-[#5A6B94]">Ask your parent for the family code</p>
      </header>

      <div className="card-pop w-full max-w-sm bg-white rounded-[2rem] shadow-xl shadow-blue-600/10 p-6 sm:p-8 flex flex-col gap-4">
        <input
          value={code}
          onChange={e => setCode(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') go(); }}
          placeholder="FAMILY-CODE"
          autoFocus
          className="text-center text-2xl tracking-widest uppercase border-4 border-[#BFD4FF] focus:border-sky-400 outline-none rounded-2xl p-4 w-full bg-[#F6F9FF] placeholder:text-[#9FB2D8]"
        />
        <button
          onClick={go}
          disabled={busy}
          className="bg-gradient-to-br from-sky-400 to-blue-600 text-white text-xl font-bold rounded-2xl px-10 py-4 shadow-lg shadow-blue-600/25 transition-transform duration-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-60 disabled:hover:translate-y-0"
        >
          {busy ? 'Opening…' : "Let's go! 🚀"}
        </button>
        {err && <p className="text-center text-rose-600 text-sm">{err}</p>}
      </div>
    </main>
  );
}
