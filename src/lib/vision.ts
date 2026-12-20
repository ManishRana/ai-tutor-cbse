import type Anthropic from '@anthropic-ai/sdk';

export type HistoryTurn = { role: 'user' | 'assistant'; content: string; uploadId?: number };
export type StoredImage = { mime: string; dataB64: string };

const DEFAULT_PHOTO_PROMPT =
  'Here is a photo of my homework. Tell me what questions you can see, and ask me which one I want help with.';

// Maps chat history (text + optional homework-photo references) to the
// model's message format. Photos ride along in their own turn so the tutor
// can keep reading the sheet across the whole conversation.
export function historyToModelMessages(
  history: HistoryTurn[],
  images: Map<number, StoredImage>,
): Anthropic.Beta.BetaMessageParam[] {
  return history.map(turn => {
    if (turn.role !== 'user' || !turn.uploadId) {
      return { role: turn.role, content: turn.content };
    }
    const img = images.get(turn.uploadId);
    if (!img) {
      return { role: 'user', content: `${turn.content}\n[photo no longer available]` };
    }
    return {
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: img.mime as 'image/jpeg', data: img.dataB64 } },
        { type: 'text', text: turn.content.trim() || DEFAULT_PHOTO_PROMPT },
      ],
    };
  });
}
