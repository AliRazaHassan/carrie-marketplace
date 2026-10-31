import { AppError } from "@/lib/errors";

/** Chat-only TTS via ElevenLabs — no telephony / calling. */
export function ttsConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY?.trim());
}

export function elevenLabsVoiceId(): string {
  return process.env.ELEVENLABS_VOICE_ID?.trim() || "EXAVITQu4vr4xnSDxMaL"; // Sarah — soft concierge tone
}

export function elevenLabsModelId(): string {
  return process.env.ELEVENLABS_TTS_MODEL?.trim() || "eleven_flash_v2_5";
}

/**
 * Synthesize short concierge reply audio (mp3).
 * Uses the REST API so we do not require the ElevenLabs SDK dependency.
 */
export async function synthesizeSpeech(text: string): Promise<Buffer> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new AppError("INTEGRATION_UNAVAILABLE", "Voice playback is not configured");
  const cleaned = text.replace(/\s+/g, " ").trim().slice(0, 1200);
  if (!cleaned) throw new AppError("VALIDATION_FAILED", "Nothing to read aloud");

  const voiceId = elevenLabsVoiceId();
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": key,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: cleaned,
      model_id: elevenLabsModelId(),
      voice_settings: { stability: 0.45, similarity_boost: 0.75 },
    }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new AppError("INTEGRATION_UNAVAILABLE", `Voice provider error ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`);
  }
  return Buffer.from(await res.arrayBuffer());
}
