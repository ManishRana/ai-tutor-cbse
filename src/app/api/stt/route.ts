import { getSession } from '@/lib/session';
import { speechToText } from '@/lib/sarvam';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request) {
  if (!(await getSession())) return new Response('unauthorized', { status: 401 });
  const form = await req.formData();
  const file = form.get('audio');
  if (!(file instanceof Blob)) return new Response('no audio', { status: 400 });
  try { return Response.json({ transcript: await speechToText(file) }); }
  catch (e) { console.error(e); return Response.json({ error: 'stt_failed' }, { status: 502 }); }
}
