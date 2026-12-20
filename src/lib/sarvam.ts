const BASE = 'https://api.sarvam.ai';
const key = () => process.env.SARVAM_API_KEY!;

// Verified against docs.sarvam.ai on 2026-09-28:
//   STT: POST /speech-to-text  (multipart: file, model, language_code)
//   TTS: POST /text-to-speech  (json: text, language_code, speaker, model)
export const STT_MODEL = 'saaras:v4';
export const TTS_MODEL = 'bulbul:v3';
export const TTS_SPEAKER = 'priya'; // warm female voice, bulbul:v3 roster
// MP3 at the default 22050 Hz is ~60% smaller than the default WAV with no loss
// in clarity (round-trip checked). 16000 Hz came out LARGER, so keep the default.
export const TTS_CODEC = 'mp3';
export const TTS_MIME = 'audio/mpeg';
const TTS_MAX_CHARS = 2500; // bulbul:v3 limit

// Filename whose extension matches the audio's real format; the docs don't
// say whether Sarvam detects format from content or name, so send both right.
export function audioFileName(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('mp4') || m.includes('m4a')) return 'audio.m4a';
  if (m.includes('aac')) return 'audio.aac';
  if (m.includes('mpeg') || m.includes('mp3')) return 'audio.mp3';
  if (m.includes('ogg')) return 'audio.ogg';
  if (m.includes('wav')) return 'audio.wav';
  return 'audio.webm';
}

export async function speechToText(file: Blob): Promise<string> {
  // Sarvam rejects a content type with codec parameters ("audio/webm;codecs=opus")
  const type = file.type.split(';')[0].trim().toLowerCase() || 'audio/webm';
  const fd = new FormData();
  fd.append('file', new Blob([file], { type }), audioFileName(type));
  fd.append('model', STT_MODEL);
  fd.append('language_code', 'unknown'); // auto-detect hi/en/Hinglish
  const r = await fetch(`${BASE}/speech-to-text`, {
    method: 'POST', headers: { 'api-subscription-key': key() }, body: fd,
  });
  if (!r.ok) throw new Error(`sarvam stt ${r.status}: ${await r.text()}`);
  return (await r.json()).transcript ?? '';
}

export async function textToSpeech(text: string, languageCode: 'hi-IN' | 'en-IN' = 'hi-IN'): Promise<string> { // base64 mp3
  const r = await fetch(`${BASE}/text-to-speech`, {
    method: 'POST',
    headers: { 'api-subscription-key': key(), 'content-type': 'application/json' },
    body: JSON.stringify({
      text: text.slice(0, TTS_MAX_CHARS), model: TTS_MODEL,
      speaker: TTS_SPEAKER, language_code: languageCode, output_audio_codec: TTS_CODEC,
    }),
  });
  if (!r.ok) throw new Error(`sarvam tts ${r.status}: ${await r.text()}`);
  return (await r.json()).audios?.[0] ?? '';
}
