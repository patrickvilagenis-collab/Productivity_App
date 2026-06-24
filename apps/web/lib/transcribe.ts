// Audio -> transcript. Primary provider: OpenAI gpt-4o-transcribe (Whisper-class).
// Swap to Deepgram by implementing the same signature.
//
// STUB: shows the call shape; wire up the SDK during Phase 1.

import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.TRANSCRIBE_MODEL ?? "gpt-4o-transcribe";

/**
 * Transcribe an audio file (e.g. Telegram OPUS/.oga voice note).
 * @param audio  the audio bytes
 * @param filename  original filename incl. extension (helps format detection)
 */
export async function transcribe(audio: Blob, filename = "voice.oga"): Promise<string> {
  const file = new File([audio], filename);
  const res = await openai.audio.transcriptions.create({
    file,
    model: MODEL,
    // language: "en", // optional hint; omit for auto-detect / multilingual
  });
  return res.text.trim();
}
