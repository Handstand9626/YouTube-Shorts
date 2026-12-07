import {
  ATTRIBUTES,
  BUILDING_TYPES,
  type AiProviderId,
  type ActivityEntry,
  type NexusAction,
  type NexusMemory,
  type NexusMemoryKind,
  type NexusPersonality,
  type PermissionScope,
  type PlayerState,
  type QuestCompletion,
  type QuestDraft,
  type QuestView,
  type WorldState,
} from "@universe/shared";
import {
  ATTRIBUTE_INFO,
  BUILDING_DEFINITIONS,
  PROFESSION_INFO,
  SEASON_LABELS,
  TECHS,
  WEATHER_LABELS,
  dayKeyOf,
  effectiveStreak,
  gameTimeOf,
  levelProgress,
  moodLabel,
  settlementSummary,
} from "@universe/simulation";
import { checkPermission, type PermissionLevels } from "../permissions/policy.js";
import { detectIntent, type NexusIntent } from "./intents.js";
import { extractMemories, memoryFromCommand, searchMemories, topMemories, type MemoryDraft } from "./memory.js";
import { generateQuestDrafts, weakestAttribute } from "./questGenerator.js";
import { buildDailySummary } from "./summary.js";
import { Voice, formatNumber, listJoin } from "./voice.js";

/** Everything Nexus may look at when answering. Loaded by the API service. */
export interface NexusContext {
  now: Date;
  timeZone: string;
  personality: NexusPersonality;
  permissions: PermissionLevels;
  player: PlayerState;
  /** Quests as views for the current period (archived ones may be omitted). */
  quests: readonly QuestView[];
  completions: readonly QuestCompletion[];
  activities: readonly ActivityEntry[];
  memories: readonly NexusMemory[];
  world: WorldState | null;
}

/** Side effects the caller (API) must execute after a reply. Nexus itself never writes. */
export type NexusEffect =
  | { type: "storeMemory"; memory: MemoryDraft }
  | { type: "deleteMemory"; memoryId: string };

export interface NexusReply {
  intent: NexusIntent;
  text: string;
  actions: NexusAction[];
  suggestions: QuestDraft[];
  effects: NexusEffect[];
  provider: AiProviderId;
}

const nav = (label: string, route: string): NexusAction => ({ type: "navigate", label, payload: { route } });

function permissionAction(scope: PermissionScope): NexusAction {
  return { type: "permissionRequired", label: "Erlauben", payload: { scope } };
}

const KIND_LABELS: Record<NexusMemoryKind, string> = {
  fact: "Fakt",
  preference: "Vorliebe",
  goal: "Ziel",
  note: "Notiz",
};

class RuleResponder {
  readonly voice: Voice;
  readonly actions: NexusAction[] = [];
  readonly effects: NexusEffect[] = [];
  suggestions: QuestDraft[] = [];

  constructor(
    readonly ctx: NexusContext,
    key: string,
  ) {
    this.voice = new Voice(ctx.personality, key);
  }

  /** Returns an explanation text when the scope is not allowed (and adds an approval button for `ask`). */
  denied(scope: PermissionScope, what: string): string | null {
    const decision = checkPermission(this.ctx.permissions, scope);
    if (decision === "allowed") return null;
    if (decision === "needsApproval") {
      this.actions.push(permissionAction(scope));
      return `Dafür brauche ich deine Erlaubnis (${what}). Du kannst sie mit einem Klick erteilen.`;
    }
    return `Das darf ich nicht: ${what} ist in deinen Berechtigungen gesperrt.`;
  }

  get name(): string {
    return this.ctx.player.name;
  }

  // ---------------------------------------------------------------- intents

  greeting(): string {
    const v = this.voice;
    const open = this.ctx.quests.filter((q) => q.status === "active" && q.available).length;
    const details = this.ctx.player.pause.active
      ? ["Du bist im Pausenmodus. Erhol dich gut – dein Fortschritt bleibt erhalten."]
      : open > 0
        ? [`Heute ${open === 1 ? "wartet eine offene Quest" : `warten ${open} offene Quests`} auf dich.`]
        : ["Alle Quests für heute sind erledigt."];
    return v.compose({ tag: "greeting", headline: v.greeting(this.name), details, extras: [v.maybeJoke()] });
  }

  thanks(): string {
    return this.voice.compose({ tag: "thanks", headline: this.voice.thanks() });
  }

  help(): string {
    return this.voice.compose({
      tag: "help",
      headline: `Ich bin ${this.ctx.personality.name}, dein Begleiter. Frag mich zum Beispiel:`,
      details: [
        "• „Wie ist mein Status?“ – Stufe, XP, Attribute und Serie",
        "• „Welche Quests habe ich?“ oder „Schlag mir eine Quest vor“",
        "• „Wie war mein Tag?“ – Tageszusammenfassung",
        "• „Wie geht es der Insel?“, „Wie ist das Wetter?“, „Wer lebt auf der Insel?“",
        "• „Wie geht es <Name>?“ – Auskunft über eine Person auf der Insel",
        "• „Forschung“ oder „Gebäude“ – Stand der Siedlung",
        "• „Merke dir, dass …“, „Was weißt du über mich?“, „Vergiss, dass …“",
      ],
    });
  }

  status(): string {
    const blocked = this.denied("player.read", "dein Profil lesen");
    if (blocked) return blocked;
    const p = this.ctx.player;
    const progress = levelProgress(p.totalXp);
    const streak = effectiveStreak(p, this.ctx.now);
    const sorted = [...ATTRIBUTES].sort((a, b) => p.attributes[b].xp - p.attributes[a].xp);
    const best = sorted.slice(0, 2).map((a) => `${ATTRIBUTE_INFO[a].label} ${p.attributes[a].level}`);
    const weakest = weakestAttribute(p);
    const attributeLine =
      p.attributes[sorted[0]!].xp === 0
        ? "Alle Attribute stehen noch am Anfang – jede Quest bringt dich voran."
        : `Stärkste Attribute: ${listJoin(best)}. Am meisten Luft nach oben: ${ATTRIBUTE_INFO[weakest].label}.`;
    this.actions.push(nav("Zum Profil", "/profile"));
    return this.voice.compose({
      tag: "status",
      headline: `Stufe ${progress.level} mit ${formatNumber(p.totalXp)} XP – noch ${formatNumber(
        Math.max(0, progress.xpForNextLevel - progress.xpIntoLevel),
      )} XP bis zur nächsten Stufe.`,
      details: [
        `Aether: ${formatNumber(p.currency)} Æ.`,
        streak > 0 ? `Serie: ${streak} ${streak === 1 ? "Tag" : "Tage"} (Rekord ${p.stats.streak.best}).` : "Noch keine aktive Serie.",
        attributeLine,
        `Insgesamt ${p.stats.questsCompleted} Quests erledigt, ${p.achievements.length} Erfolge freigeschaltet.`,
      ],
      extras: [p.pause.active ? "Pausenmodus ist aktiv – deine Serie ist geschützt." : this.voice.maybeEncourage()],
    });
  }

  quests(): string {
    const blocked = this.denied("player.read", "deine Quests lesen");
    if (blocked) return blocked;
    const active = this.ctx.quests.filter((q) => q.status === "active");
    const open = active.filter((q) => q.available);
    const done = active.filter((q) => q.completedThisPeriod);
    this.actions.push(nav("Zu den Quests", "/quests"));
    if (active.length === 0) {
      return this.voice.compose({ tag: "quests", headline: "Du hast gerade keine aktiven Quests. Soll ich dir welche vorschlagen?" });
    }
    if (open.length === 0) {
      return this.voice.compose({
        tag: "quests",
        headline: `Alle ${active.length} Quests sind für diesen Zeitraum erledigt. Stark!`,
        extras: [this.voice.maybeEncourage()],
      });
    }
    return this.voice.compose({
      tag: "quests",
      headline: `${open.length} von ${active.length} Quests sind offen${done.length > 0 ? `, ${done.length} schon erledigt` : ""}.`,
      details: open.slice(0, 6).map((q) => `• ${q.title} (${q.recurrence === "daily" ? "täglich" : q.recurrence === "weekly" ? "wöchentlich" : "einmalig"}, +${q.reward.xp} XP)`),
    });
  }

  suggest(): string {
    const blocked = this.denied("player.read", "dein Profil lesen");
    if (blocked) return blocked;
    this.suggestions = generateQuestDrafts({
      now: this.ctx.now,
      timeZone: this.ctx.timeZone,
      player: this.ctx.player,
      quests: this.ctx.quests,
      world: checkPermission(this.ctx.permissions, "world.read") === "allowed" ? this.ctx.world : null,
      count: 3,
    });
    if (this.suggestions.length === 0) {
      return this.voice.compose({ tag: "suggestion", headline: "Mir fällt gerade keine neue Quest ein – du hast schon alles auf dem Zettel." });
    }
    this.suggestions.forEach((draft, index) =>
      this.actions.push({ type: "questSuggested", label: draft.title, payload: { index } }),
    );
    return this.voice.compose({
      tag: "suggestion",
      headline: `Ich habe ${this.suggestions.length === 1 ? "einen Vorschlag" : `${this.suggestions.length} Vorschläge`} für dich:`,
      details: this.suggestions.map((d) => `• ${d.title} (+${d.reward.xp} XP) – ${d.reason}`),
    });
  }

  dailySummary(): string {
    const blocked = this.denied("player.read", "dein Profil lesen");
    if (blocked) return blocked;
    if (!this.ctx.world) return "Die Welt ist gerade nicht geladen – versuch es gleich noch einmal.";
    const summary = buildDailySummary({
      dayKey: dayKeyOf(this.ctx.now, this.ctx.timeZone),
      now: this.ctx.now,
      timeZone: this.ctx.timeZone,
      player: this.ctx.player,
      quests: this.ctx.quests,
      completions: this.ctx.completions,
      activities: this.ctx.activities,
      world: this.ctx.world,
      suggestions: [],
      personality: this.ctx.personality,
    });
    return summary.text;
  }

  private world(what: string): WorldState | string {
    const blocked = this.denied("world.read", what);
    if (blocked) return blocked;
    return this.ctx.world ?? "Die Welt ist gerade nicht geladen – versuch es gleich noch einmal.";
  }

  worldStatus(): string {
    const world = this.world("den Zustand der Insel lesen");
    if (typeof world === "string") return world;
    const s = settlementSummary(world);
    const time = gameTimeOf(world.tick);
    const r = world.resources;
    const details = [
      `Vorräte: ${formatNumber(r.food)} Nahrung, ${formatNumber(r.wood)} Holz, ${formatNumber(r.stone)} Stein, ${formatNumber(r.research)} Forschungspunkte.`,
      s.foodDaysLeft !== null ? `Die Nahrung reicht für etwa ${formatNumber(s.foodDaysLeft, 1)} Tage.` : "Niemand braucht gerade Nahrung.",
      s.homeless > 0 ? `${s.homeless} ${s.homeless === 1 ? "Person hat" : "Personen haben"} kein Zuhause.` : "Alle haben ein Dach über dem Kopf.",
      s.constructionSites > 0 ? `${s.constructionSites} ${s.constructionSites === 1 ? "Baustelle ist" : "Baustellen sind"} aktiv.` : "Gerade wird nichts gebaut.",
      ...world.activeEvents.map((e) => `Ereignis: ${e.title}.`),
    ];
    this.actions.push(nav("Zur Welt", "/world"));
    return this.voice.compose({
      tag: "world",
      headline: `${world.name} hat ${s.population} Bewohner, die Stimmung ist ${moodLabel(s.averageMood)} (${Math.round(
        s.averageMood,
      )} %). Es ist Tag ${time.dayOfSeason} im ${SEASON_LABELS[time.season]}, Jahr ${time.year}.`,
      details,
    });
  }

  weather(): string {
    const world = this.world("das Wetter der Insel lesen");
    if (typeof world === "string") return world;
    const time = gameTimeOf(world.tick);
    const clock = `${String(time.hour).padStart(2, "0")}:${String(time.minute).padStart(2, "0")}`;
    return this.voice.compose({
      tag: "weather",
      headline: `Auf ${world.name} ist es ${WEATHER_LABELS[world.weather.current]} bei ${formatNumber(world.weather.temperature, 1)} °C.`,
      details: [`Es ist ${clock} Uhr (${time.isNight ? "Nacht" : "Tag"}), ${SEASON_LABELS[time.season]}, Tag ${time.dayOfSeason}.`],
    });
  }

  npcInfo(npcId: string): string {
    const world = this.world("Informationen über die Bewohner lesen");
    if (typeof world === "string") return world;
    const npc = world.npcs.find((n) => n.id === npcId);
    if (!npc) return "Diese Person kenne ich nicht.";
    const needs = Object.entries(npc.needs).sort((a, b) => a[1] - b[1]);
    const [lowestNeed, lowestValue] = needs[0]!;
    const needLabels: Record<string, string> = { hunger: "Sättigung", energy: "Energie", social: "Geselligkeit", comfort: "Komfort" };
    const friend = [...npc.relationships].sort((a, b) => b.affinity - a.affinity)[0];
    const friendName = friend && friend.affinity > 20 ? world.npcs.find((n) => n.id === friend.npcId)?.name : undefined;
    const goal = npc.goals.find((g) => g.completedAtTick === null);
    this.actions.push(nav(`${npc.name} ansehen`, `/world/npcs/${npc.id}`));
    return this.voice.compose({
      tag: "npc",
      headline: `${npc.name} (${npc.age}) ist ${moodLabel(npc.mood)} und gerade beschäftigt: ${npc.action.reason}.`,
      details: [
        `Beruf: ${PROFESSION_INFO[npc.profession].label}.`,
        lowestValue < 40 ? `Braucht bald mehr ${needLabels[lowestNeed] ?? lowestNeed}.` : "Alle Bedürfnisse sind gut erfüllt.",
        friendName ? `Am besten versteht sich ${npc.name} mit ${friendName}.` : `${npc.name} sucht noch enge Freundschaften.`,
        goal ? `Ziel: ${goal.description}.` : "Hat gerade kein persönliches Ziel.",
        npc.homeId ? "Hat ein Zuhause." : "Hat noch kein Zuhause.",
      ],
    });
  }

  npcsList(): string {
    const world = this.world("Informationen über die Bewohner lesen");
    if (typeof world === "string") return world;
    const byProfession = new Map<string, number>();
    for (const npc of world.npcs) byProfession.set(npc.profession, (byProfession.get(npc.profession) ?? 0) + 1);
    const sorted = [...world.npcs].sort((a, b) => b.mood - a.mood);
    const happiest = sorted[0];
    const saddest = sorted[sorted.length - 1];
    this.actions.push(nav("Zur Welt", "/world"));
    return this.voice.compose({
      tag: "npc",
      headline: `Auf ${world.name} leben ${world.npcs.length} Personen.`,
      details: [
        `Berufe: ${listJoin([...byProfession].map(([p, n]) => `${n}× ${PROFESSION_INFO[p as keyof typeof PROFESSION_INFO].label}`))}.`,
        happiest ? `Am glücklichsten: ${happiest.name} (${Math.round(happiest.mood)} %).` : "",
        saddest && saddest !== happiest ? `Braucht Aufmunterung: ${saddest.name} (${Math.round(saddest.mood)} %).` : "",
      ].filter(Boolean),
    });
  }

  research(): string {
    const world = this.world("den Forschungsstand lesen");
    if (typeof world === "string") return world;
    const active = world.research.activeTechId;
    const unlocked = world.research.unlocked.map((id) => TECHS[id].name);
    this.actions.push(nav("Zur Forschung", "/world/research"));
    const headline = active
      ? `Die Bibliothek erforscht „${TECHS[active].name}“: ${formatNumber(Math.floor(world.research.progress[active] ?? 0))} von ${TECHS[active].cost} Punkten.`
      : unlocked.length === Object.keys(TECHS).length
        ? "Alle bekannten Technologien sind erforscht."
        : "Gerade wird nichts erforscht.";
    return this.voice.compose({
      tag: "research",
      headline,
      details: [
        `Vorrat: ${formatNumber(world.resources.research)} Forschungspunkte.`,
        unlocked.length > 0 ? `Bereits erforscht: ${listJoin(unlocked)}.` : "Noch keine Technologie erforscht.",
        "Lernen, Lesen und Programmieren bringen Forschungspunkte auf die Insel.",
      ],
    });
  }

  buildings(): string {
    const world = this.world("die Gebäude der Insel lesen");
    if (typeof world === "string") return world;
    const s = settlementSummary(world);
    const counts = BUILDING_TYPES.map((type) => ({
      type,
      active: world.buildings.filter((b) => b.type === type && b.status === "active").length,
      building: world.buildings.filter((b) => b.type === type && b.status === "construction").length,
    })).filter((c) => c.active + c.building > 0);
    const advice =
      s.homeless > 0
        ? "Tipp: Ein weiteres Haus würde allen ein Zuhause geben."
        : s.foodDaysLeft !== null && s.foodDaysLeft < 5
          ? "Tipp: Eine weitere Farm würde die Nahrung sichern."
          : null;
    this.actions.push(nav("Bauen", "/world"));
    return this.voice.compose({
      tag: "buildings",
      headline: `${world.name} hat ${world.buildings.filter((b) => b.status === "active").length} fertige Gebäude und ${s.constructionSites} ${
        s.constructionSites === 1 ? "Baustelle" : "Baustellen"
      }.`,
      details: counts.map(
        (c) => `• ${BUILDING_DEFINITIONS[c.type].name}: ${c.active}${c.building > 0 ? ` (+${c.building} im Bau)` : ""}`,
      ),
      extras: [advice],
    });
  }

  pause(): string {
    const p = this.ctx.player;
    this.actions.push(nav(p.pause.active ? "Pause beenden" : "Pause einlegen", "/profile"));
    if (p.pause.active) {
      return this.voice.compose({
        tag: "pause",
        headline: "Du bist bereits im Pausenmodus. Deine Serie und dein Fortschritt sind geschützt.",
        details: ["Wenn du bereit bist, kannst du die Pause im Profil beenden."],
      });
    }
    return this.voice.compose({
      tag: "pause",
      headline: "Pausen sind wichtig. Im Pausenmodus bleibt deine Serie erhalten und ich erinnere dich nicht an Quests.",
      details: ["Du kannst ihn im Profil aktivieren – auch mit einem Enddatum."],
    });
  }

  motivation(): string {
    const p = this.ctx.player;
    const streak = effectiveStreak(p, this.ctx.now);
    const easiest = this.ctx.quests
      .filter((q) => q.status === "active" && q.available)
      .sort((a, b) => a.reward.xp - b.reward.xp)[0];
    return this.voice.compose({
      tag: "motivation",
      headline: this.voice.encouragement(),
      details: [
        streak > 0 ? `Du hast schon ${streak} ${streak === 1 ? "Tag" : "Tage"} in Folge etwas geschafft.` : "Jeder Neuanfang beginnt mit einem kleinen Schritt.",
        easiest ? `Wie wäre es mit etwas Kleinem: „${easiest.title}“?` : "Vielleicht ist heute auch ein guter Tag für eine Pause.",
        this.ctx.world ? `Die Bewohner von ${this.ctx.world.name} profitieren von jedem deiner Schritte.` : "",
      ].filter(Boolean),
    });
  }

  remember(argument: string | null): string {
    const blocked = this.denied("memory.write", "Erinnerungen speichern");
    if (blocked) return blocked;
    const draft = argument ? memoryFromCommand(argument) : null;
    if (!draft) return "Was soll ich mir merken? Zum Beispiel: „Merke dir, dass ich morgens am besten lerne.“";
    this.effects.push({ type: "storeMemory", memory: draft });
    this.actions.push({ type: "memoryStored", label: "Gemerkt", payload: { content: draft.content, kind: draft.kind } });
    return this.voice.compose({ tag: "memory", headline: `Gemerkt (${KIND_LABELS[draft.kind]}): „${draft.content}“` });
  }

  recall(argument: string | null): string {
    const memories = argument ? searchMemories(this.ctx.memories, argument) : topMemories(this.ctx.memories, 8);
    this.actions.push(nav("Erinnerungen verwalten", "/nexus/memories"));
    if (memories.length === 0) {
      return argument
        ? `Dazu weiß ich nichts. Sag einfach „Merke dir, dass …“.`
        : "Ich weiß noch nichts über dich. Erzähl mir etwas mit „Merke dir, dass …“.";
    }
    return this.voice.compose({
      tag: "memory",
      headline: argument ? "Dazu weiß ich Folgendes:" : `Ich weiß ${memories.length === 1 ? "eine Sache" : `${memories.length} Dinge`} über dich:`,
      details: memories.slice(0, 8).map((m) => `• ${m.content}`),
    });
  }

  forget(argument: string | null): string {
    const blocked = this.denied("memory.write", "Erinnerungen löschen");
    if (blocked) return blocked;
    this.actions.push(nav("Erinnerungen verwalten", "/nexus/memories"));
    if (!argument || /^alles\b/i.test(argument.trim())) {
      return "Einzelne Dinge vergesse ich gern – sag mir, was genau. Alles auf einmal löschst du sicherer in der Erinnerungsverwaltung.";
    }
    const match = searchMemories(this.ctx.memories, argument)[0];
    if (!match) return "Dazu habe ich nichts gespeichert.";
    this.effects.push({ type: "deleteMemory", memoryId: match.id });
    this.actions.push({ type: "memoryDeleted", label: "Vergessen", payload: { memoryId: match.id, content: match.content } });
    return this.voice.compose({ tag: "memory", headline: `Erledigt, ich habe vergessen: „${match.content}“` });
  }

  unknown(text: string): string {
    if (checkPermission(this.ctx.permissions, "memory.write") === "allowed") {
      const extracted = extractMemories(text);
      if (extracted.length > 0 && !this.ctx.memories.some((m) => m.content === extracted[0]!.content)) {
        for (const memory of extracted) {
          this.effects.push({ type: "storeMemory", memory });
          this.actions.push({ type: "memoryStored", label: "Gemerkt", payload: { content: memory.content, kind: memory.kind } });
        }
        return this.voice.compose({ tag: "memory", headline: `Danke, das merke ich mir: „${extracted[0]!.content}“` });
      }
    }
    return this.voice.compose({
      tag: "help",
      headline: "Das habe ich nicht verstanden.",
      details: ["Frag mich nach deinem Status, deinen Quests, der Insel oder sag „Hilfe“."],
    });
  }
}

/** Deterministic rule-based answer – the baseline that always works without any LLM. */
export function respondWithRules(ctx: NexusContext, text: string): NexusReply {
  const npcNames = ctx.world && checkPermission(ctx.permissions, "world.read") === "allowed" ? ctx.world.npcs : [];
  const { intent, argument } = detectIntent(text, npcNames);
  const responder = new RuleResponder(ctx, `${ctx.player.id}:${ctx.now.toISOString()}:${text}`);
  let reply: string;
  switch (intent) {
    case "greeting":
      reply = responder.greeting();
      break;
    case "thanks":
      reply = responder.thanks();
      break;
    case "help":
      reply = responder.help();
      break;
    case "status":
      reply = responder.status();
      break;
    case "quests":
      reply = responder.quests();
      break;
    case "suggest_quest":
      reply = responder.suggest();
      break;
    case "daily_summary":
      reply = responder.dailySummary();
      break;
    case "world_status":
      reply = responder.worldStatus();
      break;
    case "weather":
      reply = responder.weather();
      break;
    case "npc_info":
      reply = responder.npcInfo(argument ?? "");
      break;
    case "npcs_list":
      reply = responder.npcsList();
      break;
    case "research":
      reply = responder.research();
      break;
    case "buildings":
      reply = responder.buildings();
      break;
    case "pause":
      reply = responder.pause();
      break;
    case "motivation":
      reply = responder.motivation();
      break;
    case "remember":
      reply = responder.remember(argument);
      break;
    case "recall":
      reply = responder.recall(argument);
      break;
    case "forget":
      reply = responder.forget(argument);
      break;
    case "unknown":
      reply = responder.unknown(text);
      break;
  }
  return {
    intent,
    text: reply,
    actions: responder.actions,
    suggestions: responder.suggestions,
    effects: responder.effects,
    provider: "rules",
  };
}

export { KIND_LABELS as MEMORY_KIND_LABELS };
