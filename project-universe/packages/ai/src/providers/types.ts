import type { AiProviderId, AiProviderStatus } from "@universe/shared";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GenerateOptions {
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

/**
 * LLM provider abstraction. `generate` returns `null` when the provider does not generate text
 * (the built-in rules provider). Network providers throw `ProviderError` on failure.
 */
export interface AiProvider {
  readonly id: AiProviderId;
  readonly label: string;
  readonly local: boolean;
  readonly costs: "free" | "paid";
  readonly model: string | null;
  /** True when configured (e.g. API key present). */
  isEnabled(): boolean;
  generate(messages: ChatMessage[], options?: GenerateOptions): Promise<string | null>;
  /** Cheap availability check (no paid tokens). */
  probe(): Promise<boolean>;
}

export class ProviderError extends Error {
  constructor(
    readonly providerId: AiProviderId,
    message: string,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export function providerStatus(provider: AiProvider, available: boolean | null): AiProviderStatus {
  return {
    id: provider.id,
    label: provider.label,
    enabled: provider.isEnabled(),
    available,
    local: provider.local,
    costs: provider.costs,
    model: provider.model,
  };
}
