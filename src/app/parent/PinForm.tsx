'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function PinForm({ needCode = false }: { needCode?: boolean }) {
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function go() {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      if (needCode) {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
        if (!r.ok) { setErr('Family code not found'); return; }
      }
      const r2 = await fetch('/api/parent/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin }) });
      if (r2.ok) router.refresh();
      else setErr(r2.status === 429 ? 'Too many tries. Wait 15 minutes.' : 'Wrong PIN');
    } finally { setBusy(false); }
  }
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-6 p-6 bg-[#EEF4FF] text-[#1E2A4A] font-display">
      <header className="text-center">
        <h1 className="text-3xl font-bold">Parent view</h1>
        <p className="mt-1 text-[#5A6B94]">Progress, transcripts & homework photos</p>
      </header>
      <div className="card-pop w-full max-w-sm bg-white rounded-[2rem] shadow-xl shadow-blue-600/10 p-6 sm:p-8 flex flex-col gap-3">
        {needCode && (
          <input value={code} onChange={e => setCode(e.target.value)} placeholder="FAMILY-CODE"
            onKeyDown={e => { if (e.key === 'Enter') go(); }}
            className="text-center uppercase tracking-widest border-2 border-[#BFD4FF] focus:border-sky-400 outline-none rounded-xl p-3 bg-[#F6F9FF] placeholder:text-[#9FB2D8]" />
        )}
        <input value={pin} onChange={e => setPin(e.target.value)} placeholder="PIN" type="password" inputMode="numeric"
          onKeyDown={e => { if (e.key === 'Enter') go(); }}
          className="text-center tracking-widest border-2 border-[#BFD4FF] focus:border-sky-400 outline-none rounded-xl p-3 bg-[#F6F9FF] placeholder:text-[#9FB2D8]" />
        <button onClick={go} disabled={busy}
          className="bg-[#1E2A4A] text-white font-semibold rounded-xl px-8 py-3 transition-transform duration-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-60">
          {busy ? 'Opening…' : 'Open'}
        </button>
        {err && <p className="text-center text-rose-600 text-sm">{err}</p>}
      </div>
    </main>
  );
}
