import type { Npc, NpcThought, WorldState } from "@universe/shared";
import { PROFESSION_INFO, Rng, WEATHER_LABELS, gameTimeOf, moodLabel } from "@universe/simulation";
import { checkPermission, scopeForProvider, type PermissionLevels } from "../permissions/policy.js";
import { ProviderError, type AiProvider } from "../providers/types.js";

const NEED_THOUGHTS = {
  hunger: ["Mein Magen knurrt. Zeit für eine Mahlzeit.", "Ich könnte jetzt wirklich etwas essen."],
  energy: ["Ich bin todmüde.", "Noch ein bisschen, dann lege ich mich hin."],
  social: ["Ich hätte gern jemanden zum Reden.", "Es ist einsam heute."],
  comfort: ["Ein warmes Zuhause wäre jetzt schön.", "Ich wünschte, ich hätte es gemütlicher."],
} as const;

const ACTION_THOUGHTS: Record<Npc["action"]["type"], readonly string[]> = {
  idle: ["Mal sehen, was der Tag noch bringt.", "Ein ruhiger Moment."],
  sleep: ["Zzz …", "(träumt von einer reichen Ernte)"],
  eat: ["Das tut gut.", "Ein gutes Essen hebt die Laune."],
  work: ["Die Arbeit geht voran.", "Jeder Handgriff hilft der Siedlung."],
  build: ["Stein auf Stein – bald steht es.", "Dieses Gebäude wird großartig."],
  socialize: ["Schön, mal wieder zu plaudern.", "Gute Gesellschaft ist unbezahlbar."],
  wander: ["Ich schaue mich ein wenig um.", "Die Insel ist schön heute."],
  forage: ["Vielleicht finde ich ein paar Beeren.", "Die Natur gibt, was man braucht."],
  goHome: ["Ab nach Hause.", "Feierabend!"],
};

/** Rule-based inner monologue derived from needs, action, mood, goals and weather. Deterministic per tick. */
export function npcThoughtRules(npc: Npc, world: Pick<WorldState, "tick" | "weather" | "npcs">): string {
  const rng = Rng.fromSeed(`thought:${npc.id}:${world.tick}`);
  const needs = Object.entries(npc.needs) as [keyof typeof NEED_THOUGHTS, number][];
  const [lowestNeed, lowestValue] = needs.sort((a, b) => a[1] - b[1])[0]!;
  if (lowestValue < 25) return rng.pick(NEED_THOUGHTS[lowestNeed]);

  if (npc.action.type === "sleep") return rng.pick(ACTION_THOUGHTS.sleep);
  const parts: string[] = [rng.pick(ACTION_THOUGHTS[npc.action.type])];
  if (world.weather.current === "storm" || world.weather.current === "rain") {
    parts.push(`Bei diesem Wetter (${WEATHER_LABELS[world.weather.current]}) bleibe ich lieber nah am Haus.`);
  }
  const goal = npc.goals.find((g) => g.completedAtTick === null);
  if (goal && rng.chance(0.4)) parts.push(`Ich will unbedingt: ${goal.description}.`);
  const friend = [...npc.relationships].sort((a, b) => b.affinity - a.affinity)[0];
  if (friend && friend.affinity > 40 && rng.chance(0.3)) {
    const name = world.npcs.find((n) => n.id === friend.npcId)?.name;
    if (name) parts.push(`Ich sollte nachher bei ${name} vorbeischauen.`);
  }
  if (npc.mood < 30) parts.push("Irgendwie fühle ich mich niedergeschlagen.");
  return parts.join(" ");
}

/** Sliding one-hour budget for LLM calls (protects local resources and – for cloud – money). */
export class CallBudget {
  private readonly calls: number[] = [];

  constructor(
    private readonly maxPerHour: number,
    private readonly clock: () => number = Date.now,
  ) {}

  tryConsume(): boolean {
    if (this.maxPerHour <= 0) return false;
    const now = this.clock();
    while (this.calls.length > 0 && this.calls[0]! <= now - 3_600_000) this.calls.shift();
    if (this.calls.length >= this.maxPerHour) return false;
    this.calls.push(now);
    return true;
  }

  get remaining(): number {
    const now = this.clock();
    return Math.max(0, this.maxPerHour - this.calls.filter((t) => t > now - 3_600_000).length);
  }
}

export interface NpcThinkerOptions {
  provider: AiProvider;
  permissions: () => PermissionLevels;
  /** `AI_NPC_MAX_CALLS_PER_HOUR`; 0 disables LLM thoughts entirely (default). */
  maxCallsPerHour: number;
  clock?: () => number;
}

/**
 * NPC thoughts: rules by default; optionally an LLM phrases the thought (bounded by a call
 * budget, permission-checked, cached per NPC action so polling does not cause extra calls).
 */
export class NpcThinker {
  private readonly budget: CallBudget;
  private readonly cache = new Map<string, NpcThought>();

  constructor(private readonly options: NpcThinkerOptions) {
    this.budget = new CallBudget(options.maxCallsPerHour, options.clock);
  }

  async think(npc: Npc, world: WorldState): Promise<NpcThought> {
    const rules: NpcThought = { npcId: npc.id, text: npcThoughtRules(npc, world), source: "rules", tick: world.tick };
    const { provider } = this.options;
    if (provider.id === "rules") return rules;
    if (checkPermission(this.options.permissions(), scopeForProvider(provider)) !== "allowed") return rules;

    const key = `${npc.id}:${npc.action.type}:${npc.action.startedAtTick}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    if (!this.budget.tryConsume()) return rules;

    const time = gameTimeOf(world.tick);
    const prompt = [
      `Du bist ${npc.name}, ${npc.age} Jahre alt, ${PROFESSION_INFO[npc.profession].label} auf der Insel ${world.name}.`,
      `Stimmung: ${moodLabel(npc.mood)}. Gerade: ${npc.action.reason}. Es ist ${time.hour} Uhr, Wetter: ${WEATHER_LABELS[world.weather.current]}.`,
      `Bedürfnisse (0-100, hoch = erfüllt): Sättigung ${Math.round(npc.needs.hunger)}, Energie ${Math.round(npc.needs.energy)}, Geselligkeit ${Math.round(npc.needs.social)}.`,
      "Formuliere einen einzigen kurzen Gedanken in der Ich-Form auf Deutsch (max. 20 Wörter), ohne Anführungszeichen.",
    ].join("\n");
    try {
      const text = await provider.generate([{ role: "user", content: prompt }], { maxTokens: 60, temperature: 0.9 });
      if (!text) return rules;
      const thought: NpcThought = { npcId: npc.id, text: text.replace(/^["„]|["“]$/g, "").slice(0, 200), source: "llm", tick: world.tick };
      if (this.cache.size > 500) this.cache.clear();
      this.cache.set(key, thought);
      return thought;
    } catch (error) {
      if (error instanceof ProviderError) return rules;
      throw error;
    }
  }
}
