// Browsers record different formats: Chrome/Android/Firefox do WebM, Safari
// (iPhone, iPad, Mac) historically only MP4/AAC. Asking MediaRecorder for a
// format it can't do throws, which silently broke the mic on those devices.
// Sarvam speech-to-text accepts all of these.
const PREFERRED = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'];

// isSupported is MediaRecorder.isTypeSupported in the browser; a parameter so
// the choice can be unit-tested. undefined = let the browser use its default.
export function pickRecordingMime(isSupported: (mime: string) => boolean): string | undefined {
  try { return PREFERRED.find(m => isSupported(m)); } catch { return undefined; }
}

// A MediaRecorder for the given stream in a format this browser can record.
export function createRecorder(stream: MediaStream): MediaRecorder {
  const mime = typeof MediaRecorder.isTypeSupported === 'function'
    ? pickRecordingMime(m => MediaRecorder.isTypeSupported(m))
    : undefined;
  return mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
}

// The recorded blob's type without codec parameters: Chrome reports
// "audio/webm;codecs=opus", which Sarvam rejects; it accepts "audio/webm".
export const baseMime = (mime: string) => mime.split(';')[0].trim().toLowerCase();
export const recordedType = (r: MediaRecorder) => baseMime(r.mimeType || 'audio/webm');
