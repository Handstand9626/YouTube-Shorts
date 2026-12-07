import type { AiProviderId } from "@universe/shared";
import {
  ProviderError,
  type AiProvider,
  type ChatMessage,
  type FetchFn,
  type GenerateOptions,
} from "./types.js";

const DEFAULT_TIMEOUT_MS = 20_000;

async function postJson(fetchFn: FetchFn, id: AiProviderId, url: string, body: unknown, headers: Record<string, string>, timeoutMs: number): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ProviderError(id, `Request failed: ${(error as Error).message}`);
  }
  if (!response.ok) throw new ProviderError(id, `HTTP ${response.status}`);
  return response.json();
}

/** Built-in provider: no text generation, Nexus answers with rules only. Always free. */
export class RulesProvider implements AiProvider {
  readonly id = "rules" as const;
  readonly label = "Regelbasiert (eingebaut)";
  readonly local = true;
  readonly costs = "free" as const;
  readonly model = null;
  isEnabled(): boolean {
    return true;
  }
  async generate(): Promise<string | null> {
    return null;
  }
  async probe(): Promise<boolean> {
    return true;
  }
}

/** Local models via Ollama (`/api/chat`). Free, runs on the user's machine. */
export class OllamaProvider implements AiProvider {
  readonly id = "ollama" as const;
  readonly label = "Ollama (lokal)";
  readonly local = true;
  readonly costs = "free" as const;

  constructor(
    private readonly baseUrl: string,
    readonly model: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  isEnabled(): boolean {
    return true;
  }

  async generate(messages: ChatMessage[], options: GenerateOptions = {}): Promise<string> {
    const data = (await postJson(
      this.fetchFn,
      this.id,
      `${this.baseUrl.replace(/\/$/, "")}/api/chat`,
      {
        model: this.model,
        messages,
        stream: false,
        options: { temperature: options.temperature ?? 0.7, num_predict: options.maxTokens ?? 300 },
      },
      {},
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    )) as { message?: { content?: string } };
    const content = data.message?.content?.trim();
    if (!content) throw new ProviderError(this.id, "Empty response");
    return content;
  }

  async probe(): Promise<boolean> {
    try {
      const response = await this.fetchFn(`${this.baseUrl.replace(/\/$/, "")}/api/tags`, {
        signal: AbortSignal.timeout(2000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

/**
 * Any OpenAI-compatible Chat Completions API. Potentially PAID – only enabled with an API key,
 * and Nexus additionally requires the `ai.remote` permission (default: deny).
 */
export class OpenAiCompatibleProvider implements AiProvider {
  readonly id = "openai" as const;
  readonly label = "OpenAI-kompatibel (Cloud)";
  readonly local = false;
  readonly costs = "paid" as const;

  constructor(
    private readonly baseUrl: string,
    readonly model: string,
    private readonly apiKey: string | undefined,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  isEnabled(): boolean {
    return Boolean(this.apiKey);
  }

  async generate(messages: ChatMessage[], options: GenerateOptions = {}): Promise<string> {
    if (!this.apiKey) throw new ProviderError(this.id, "OPENAI_API_KEY is not set");
    const data = (await postJson(
      this.fetchFn,
      this.id,
      `${this.baseUrl.replace(/\/$/, "")}/chat/completions`,
      { model: this.model, messages, temperature: options.temperature ?? 0.7, max_tokens: options.maxTokens ?? 300 },
      { authorization: `Bearer ${this.apiKey}` },
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    )) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new ProviderError(this.id, "Empty response");
    return content;
  }

  /** Lists models (free endpoint) – does not spend tokens. */
  async probe(): Promise<boolean> {
    if (!this.apiKey) return false;
    try {
      const response = await this.fetchFn(`${this.baseUrl.replace(/\/$/, "")}/models`, {
        headers: { authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(3000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

export interface ProviderConfig {
  AI_PROVIDER: AiProviderId;
  OLLAMA_URL: string;
  OLLAMA_MODEL: string;
  OPENAI_BASE_URL: string;
  OPENAI_MODEL: string;
  OPENAI_API_KEY?: string | undefined;
}

export interface ProviderRegistry {
  active: AiProvider;
  all: AiProvider[];
}

export function createProviders(config: ProviderConfig, fetchFn: FetchFn = fetch): ProviderRegistry {
  const rules = new RulesProvider();
  const ollama = new OllamaProvider(config.OLLAMA_URL, config.OLLAMA_MODEL, fetchFn);
  const openai = new OpenAiCompatibleProvider(config.OPENAI_BASE_URL, config.OPENAI_MODEL, config.OPENAI_API_KEY, fetchFn);
  const all: AiProvider[] = [rules, ollama, openai];
  const chosen = all.find((p) => p.id === config.AI_PROVIDER) ?? rules;
  return { active: chosen.isEnabled() ? chosen : rules, all };
}
