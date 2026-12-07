import type { NexusPersonality, NexusTone } from "@universe/shared";
import { Rng } from "@universe/simulation";

export const DEFAULT_PERSONALITY: NexusPersonality = {
  name: "Nexus",
  tone: "friendly",
  verbosity: "normal",
  humor: 0.3,
  encouragement: 0.7,
  useEmoji: false,
  language: "de",
};

type ToneTable = Record<NexusTone, readonly string[]>;

const GREETINGS: ToneTable = {
  friendly: ["Hallo {name}!", "Hey {name}, schön dich zu sehen!", "Hi {name}!"],
  professional: ["Guten Tag, {name}.", "Hallo {name}.", "Willkommen zurück, {name}."],
  playful: ["Na, {name}? Bereit fürs nächste Level?", "Yo {name}! Die Insel hat schon nach dir gefragt.", "Da bist du ja, {name}!"],
  stoic: ["{name}.", "Sei gegrüßt, {name}.", "Ein neuer Moment, {name}."],
};

const ENCOURAGEMENTS: ToneTable = {
  friendly: ["Du schaffst das!", "Jeder kleine Schritt zählt.", "Ich glaube an dich."],
  professional: ["Weiter so.", "Ein solider Fortschritt.", "Bleib bei deinem Plan."],
  playful: ["Level up wartet schon!", "Die Insel feuert dich an!", "Heldenhaft. Weiter!"],
  stoic: ["Der Weg entsteht beim Gehen.", "Beständigkeit schlägt Intensität.", "Tu, was in deiner Macht steht."],
};

const JOKES: readonly string[] = [
  "Die Bewohner munkeln, du hättest heimlich Superkräfte.",
  "Selbst die Holzfällerinnen und Holzfäller auf der Insel machen Pausen – fast so oft wie ich Witze.",
  "Ich würde ja mittrainieren, aber ich bestehe nur aus Regeln.",
  "Fun Fact: XP schmecken nach nichts, machen aber trotzdem glücklich.",
];

const THANKS: ToneTable = {
  friendly: ["Gern geschehen!", "Immer gern!", "Dafür bin ich da."],
  professional: ["Gern.", "Keine Ursache.", "Jederzeit."],
  playful: ["Kein Ding – ich nehme Bezahlung in XP!", "Ehrensache!", "Immer wieder gern, Champion!"],
  stoic: ["Gern.", "So sei es.", "Es war mir eine Pflicht."],
};

const EMOJI: Record<string, string> = {
  greeting: "👋",
  status: "📊",
  quests: "📜",
  suggestion: "💡",
  world: "🏝️",
  weather: "🌦️",
  npc: "🧑‍🌾",
  research: "🔬",
  buildings: "🏗️",
  memory: "🧠",
  pause: "⏸️",
  motivation: "💪",
  thanks: "🙂",
  summary: "🗓️",
  help: "❓",
  warning: "⚠️",
};

/**
 * Renders text in Nexus' configured personality. Variant selection is deterministic for a given
 * key, so the same question at the same moment produces the same answer (testable, no Math.random).
 */
export class Voice {
  private readonly rng: Rng;

  constructor(
    readonly personality: NexusPersonality,
    key: string,
  ) {
    this.rng = Rng.fromSeed(`voice:${key}`);
  }

  pick<T>(options: readonly T[]): T {
    return this.rng.pick(options);
  }

  greeting(name: string): string {
    return this.pick(GREETINGS[this.personality.tone]).replace("{name}", name);
  }

  thanks(): string {
    return this.pick(THANKS[this.personality.tone]);
  }

  encouragement(): string {
    return this.pick(ENCOURAGEMENTS[this.personality.tone]);
  }

  /** Adds an encouragement with probability `personality.encouragement` (deterministic). */
  maybeEncourage(): string | null {
    return this.rng.chance(this.personality.encouragement) ? this.encouragement() : null;
  }

  /** Adds a joke with probability `personality.humor` (playful tone doubles the chance). */
  maybeJoke(): string | null {
    const chance = Math.min(1, this.personality.humor * (this.personality.tone === "playful" ? 2 : 1));
    if (this.personality.tone === "stoic" || this.personality.tone === "professional") return null;
    return this.rng.chance(chance * 0.5) ? this.pick(JOKES) : null;
  }

  emoji(tag: keyof typeof EMOJI): string {
    return this.personality.useEmoji ? `${EMOJI[tag]} ` : "";
  }

  /**
   * Composes an answer. `short` keeps only the headline, `normal` adds up to 3 details,
   * `detailed` adds all details plus optional extras.
   */
  compose(parts: { tag: keyof typeof EMOJI; headline: string; details?: string[]; extras?: (string | null)[] }): string {
    const details = parts.details ?? [];
    const lines = [`${this.emoji(parts.tag)}${parts.headline}`];
    switch (this.personality.verbosity) {
      case "short":
        break;
      case "normal":
        lines.push(...details.slice(0, 3));
        break;
      case "detailed":
        lines.push(...details);
        break;
    }
    if (this.personality.verbosity !== "short") {
      for (const extra of parts.extras ?? []) if (extra) lines.push(extra);
    }
    return lines.join("\n");
  }
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString("de-DE", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function listJoin(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} und ${items[items.length - 1]}`;
}
