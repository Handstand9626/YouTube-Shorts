/**
 * Voice interfaces (prepared, NOT IMPLEMENTED in the MVP).
 * Planned implementations: browser Web Speech API in the frontend, or local Whisper (STT) and
 * Piper (TTS) behind these interfaces. See docs/ROADMAP.md.
 */
export interface SpeechToText {
  readonly id: string;
  transcribe(audio: ArrayBuffer, options?: { language?: string }): Promise<string>;
}

export interface TextToSpeech {
  readonly id: string;
  synthesize(text: string, options?: { voice?: string; language?: string }): Promise<ArrayBuffer>;
}

export class VoiceNotAvailableError extends Error {
  constructor() {
    super("Voice input/output is not implemented yet (see ROADMAP).");
    this.name = "VoiceNotAvailableError";
  }
}

/** Placeholder that makes the missing capability explicit. */
export class NoopVoice implements SpeechToText, TextToSpeech {
  readonly id = "none";
  async transcribe(): Promise<string> {
    throw new VoiceNotAvailableError();
  }
  async synthesize(): Promise<ArrayBuffer> {
    throw new VoiceNotAvailableError();
  }
}
