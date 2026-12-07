import type { NexusMessage } from "@universe/shared";
import { effectiveStreak, levelProgress, settlementSummary } from "@universe/simulation";
import { checkPermission, scopeForProvider } from "../permissions/policy.js";
import { ProviderError, type AiProvider, type ChatMessage } from "../providers/types.js";
import { topMemories } from "./memory.js";
import { respondWithRules, type NexusContext, type NexusReply } from "./rules.js";

/** Intents answered by an LLM (if one is active and allowed). Factual intents always use rules. */
const LLM_INTENTS = new Set(["unknown", "motivation", "greeting"]);

export interface NexusLogger {
  warn(obj: object, msg: string): void;
}

const TONE_PROMPTS = {
  friendly: "warmherzig, locker und ermutigend",
  professional: "sachlich, klar und respektvoll",
  playful: "verspielt, humorvoll und energiegeladen",
  stoic: "ruhig, knapp und gelassen wie ein stoischer Mentor",
} as const;

const LENGTH_PROMPTS = {
  short: "Antworte in höchstens zwei Sätzen.",
  normal: "Antworte in höchstens vier Sätzen.",
  detailed: "Antworte ausführlich, aber in höchstens acht Sätzen.",
} as const;

/** Builds a compact, privacy-conscious system prompt (no IDs, only what the answer needs). */
export function buildSystemPrompt(ctx: NexusContext): string {
  const p = ctx.personality;
  const lines = [
    `Du bist ${p.name}, ein persönlicher KI-Begleiter in der App PROJECT UNIVERSE.`,
    `Sprich Deutsch, duze die Person und sei ${TONE_PROMPTS[p.tone]}. ${LENGTH_PROMPTS[p.verbosity]}`,
    p.useEmoji ? "Du darfst sparsam Emojis verwenden." : "Verwende keine Emojis.",
    "Erfinde keine Zahlen. Wenn du etwas nicht weißt, sag es ehrlich.",
    "Du kannst keine Aktionen ausführen; verweise für Quests, Profil und Welt auf die App.",
  ];
  if (checkPermission(ctx.permissions, "player.read") === "allowed") {
    const progress = levelProgress(ctx.player.totalXp);
    const open = ctx.quests.filter((q) => q.status === "active" && q.available).map((q) => q.title);
    lines.push(
      `Person: ${ctx.player.name}, Stufe ${progress.level}, Serie ${effectiveStreak(ctx.player, ctx.now)} Tage${
        ctx.player.pause.active ? ", gerade im Pausenmodus (nicht zu Aufgaben drängen)" : ""
      }.`,
      open.length > 0 ? `Offene Quests: ${open.slice(0, 5).join("; ")}.` : "Keine offenen Quests.",
    );
  }
  const memories = topMemories(ctx.memories, 6);
  if (memories.length > 0) lines.push(`Was du über die Person weißt: ${memories.map((m) => m.content).join(" | ")}`);
  if (ctx.world && checkPermission(ctx.permissions, "world.read") === "allowed") {
    const s = settlementSummary(ctx.world);
    lines.push(
      `Die Insel ${ctx.world.name}: ${s.population} Bewohner, Stimmung ${Math.round(s.averageMood)} %, ${
        s.homeless
      } ohne Zuhause, Nahrung für ${s.foodDaysLeft ?? "∞"} Tage.`,
    );
  }
  return lines.join("\n");
}

export interface NexusOptions {
  provider: AiProvider;
  logger?: NexusLogger;
  /** Max. previous messages sent to an LLM as conversation context. */
  historyLimit?: number;
}

/**
 * Nexus orchestrator: rules first (facts, actions, memory), optional LLM for open conversation.
 * Falls back to the rule-based answer whenever the provider is not allowed or fails.
 */
export class Nexus {
  private readonly provider: AiProvider;
  private readonly logger: NexusLogger | undefined;
  private readonly historyLimit: number;

  constructor(options: NexusOptions) {
    this.provider = options.provider;
    this.logger = options.logger;
    this.historyLimit = options.historyLimit ?? 10;
  }

  get providerId() {
    return this.provider.id;
  }

  async chat(ctx: NexusContext, text: string, history: readonly NexusMessage[] = []): Promise<NexusReply> {
    const reply = respondWithRules(ctx, text);
    if (this.provider.id === "rules" || !LLM_INTENTS.has(reply.intent) || reply.effects.length > 0) return reply;

    const scope = scopeForProvider(this.provider);
    const decision = checkPermission(ctx.permissions, scope);
    if (decision !== "allowed") {
      if (decision === "needsApproval" && reply.intent === "unknown") {
        reply.actions.push({ type: "permissionRequired", label: "KI-Modell erlauben", payload: { scope } });
      }
      return reply;
    }

    const messages: ChatMessage[] = [
      { role: "system", content: buildSystemPrompt(ctx) },
      ...history
        .filter((m) => m.role !== "system")
        .slice(-this.historyLimit)
        .map((m): ChatMessage => ({ role: m.role === "user" ? "user" : "assistant", content: m.content })),
      { role: "user", content: text },
    ];
    try {
      const generated = await this.provider.generate(messages, { maxTokens: 300, temperature: 0.7 });
      if (generated) return { ...reply, text: generated.slice(0, 2000), provider: this.provider.id };
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      this.logger?.warn({ provider: this.provider.id, err: error.message }, "AI provider failed, using rule-based reply");
    }
    return reply;
  }
}
