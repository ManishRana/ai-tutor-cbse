# Voice Mode

Full-screen, Siri-style conversation view (approved via interactive mockup,
2026-10-29). Entry: the gradient orb button in the chat header.

## Conversation loop
tap orb → **listening** (real mic waveform in the orb; auto-stops after
1.4s of silence once speech was heard, 15s cap) → Saaras STT →
**thinking** → `/api/chat` streams → sentences are cut as they complete
(`SentenceCutter`) and fed to the `SpeechQueue` → **speaking** starts after
the first chunk while the model is still writing → when the queue drains,
the mic reopens automatically. Tap during speech = interrupt and talk.
✕ returns to the chat; the transcript is shared, so the whole voice
conversation is readable there (and in the parent view).

## Chunked TTS (`SpeechQueue` + `splitSpeakable`)
Speakable text is split at sentence lines into ~220-char chunks; chunk n+1
is synthesized while chunk n plays. First audio in ~1–2s instead of waiting
for whole-answer synthesis. The chat screen's 🔊 buttons use the same queue
(pause/resume/replay preserved). Small chunks also hit the TTS cache more
often.

## States & rendering
Canvas 2D orb (no three.js — light enough for budget phones): idle amber
breathing / listening teal with live waveform / thinking violet with
orbiting sparks / speaking coral pulsing. Colors and motion ported from the
approved mockup. `prefers-reduced-motion` renders static shapes.
