/**
 * Rule-based intent detection for German (and a few English) chat messages.
 * Deliberately simple and transparent: ordered keyword patterns, first match wins.
 */
export const NEXUS_INTENTS = [
  "remember",
  "forget",
  "recall",
  "greeting",
  "thanks",
  "help",
  "suggest_quest",
  "daily_summary",
  "quests",
  "status",
  "npc_info",
  "npcs_list",
  "weather",
  "research",
  "buildings",
  "world_status",
  "pause",
  "motivation",
  "unknown",
] as const;
export type NexusIntent = (typeof NEXUS_INTENTS)[number];

export interface DetectedIntent {
  intent: NexusIntent;
  /** For `npc_info`: matched NPC id. For `remember`/`forget`/`recall`: the remaining text. */
  argument: string | null;
}

/** Lowercase, unify umlauts/ß and collapse whitespace so "Wetter", "wetter" and "WETTER" match. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const has = (text: string, pattern: RegExp) => pattern.test(text);

const REMEMBER = /^(bitte )?(merk(e)? (dir|es dir)|speicher(e)?|notier(e)?|remember)\b/;
const FORGET = /^(bitte )?(vergiss|loesch(e)? (die )?erinnerung|forget)\b/;
const RECALL = /(was weisst du (ueber|von)|woran erinnerst du dich|meine erinnerungen|what do you know)/;
const GREETING = /^(hallo|hi|hey|moin|servus|guten (morgen|tag|abend)|gruess dich|hello|na)\b/;
const THANKS = /\b(danke|dankeschoen|vielen dank|thx|thanks|merci)\b/;
const HELP = /\b(hilfe|help|was kannst du|wie funktioniert|befehle)\b/;
const SUGGEST = /\b(schlag|vorschlag|vorschlaege|empfiehl|empfehlung|idee|ideen|suggest|neue quest|quest vor|was soll ich (heute )?(tun|machen))\b/;
const SUMMARY = /\b(zusammenfassung|tagesbericht|wie war mein tag|mein tag|heute geschafft|tagesrueckblick|summary)\b/;
const QUESTS = /\b(quests?|aufgaben|todo|to do|was steht an|offen)\b/;
const STATUS = /\b(status|level|stufe|xp|erfahrung|fortschritt|attribute|serie|streak|aether|waehrung|wie stehe ich|profil)\b/;
const NPCS = /\b(bewohner|einwohner|npcs?|leute|wer lebt|bevoelkerung|dorf)\b/;
const WEATHER = /\b(wetter|regen|sonne|temperatur|jahreszeit|uhrzeit|wie spaet|tageszeit|weather)\b/;
const RESEARCH = /\b(forschung|forschen|technologie|tech|erfindung|research|bibliothek)\b/;
const BUILDINGS = /\b(gebaeude|bauen|baustelle|haeuser|haus|farm|steinbruch|holzfaeller|building)\b/;
const WORLD = /\b(insel|welt|siedlung|ressourcen|nahrung|essen|holz|stein|wirtschaft|vorraete|genesis|world)\b/;
const PAUSE = /\b(pause|urlaub|krank|auszeit|pausieren|break)\b/;
const MOTIVATION = /\b(motivation|motivier|keine lust|schaffe das nicht|muede|antrieb|aufgeben|demotiviert)\b/;

function stripTrigger(original: string, trigger: RegExp): string {
  const lowered = original.trim();
  const match = normalize(lowered).match(trigger);
  if (!match) return lowered;
  // Remove as many words from the original as the trigger consumed.
  const words = match[0].trim().split(" ").length;
  return lowered
    .split(/\s+/)
    .slice(words)
    .join(" ")
    .replace(/^[,:;.\s-]+/, "")
    .trim();
}

export function detectIntent(text: string, npcNames: readonly { id: string; name: string }[] = []): DetectedIntent {
  const t = normalize(text);

  if (has(t, REMEMBER)) return { intent: "remember", argument: stripTrigger(text, REMEMBER) };
  if (has(t, FORGET)) return { intent: "forget", argument: stripTrigger(text, FORGET) };
  const recall = t.match(RECALL);
  if (recall) {
    const rest = t.slice((recall.index ?? 0) + recall[0].length).trim();
    return { intent: "recall", argument: rest === "" || rest === "mich" || rest === "me" ? null : rest };
  }

  // NPC names beat generic world keywords ("Wie geht es Mara?").
  for (const npc of npcNames) {
    const name = normalize(npc.name);
    if (name && new RegExp(`\\b${name}\\b`).test(t)) return { intent: "npc_info", argument: npc.id };
  }

  if (has(t, SUGGEST)) return { intent: "suggest_quest", argument: null };
  if (has(t, SUMMARY)) return { intent: "daily_summary", argument: null };
  if (has(t, HELP)) return { intent: "help", argument: null };
  if (has(t, MOTIVATION)) return { intent: "motivation", argument: null };
  if (has(t, PAUSE)) return { intent: "pause", argument: null };
  if (has(t, QUESTS)) return { intent: "quests", argument: null };
  if (has(t, STATUS)) return { intent: "status", argument: null };
  if (has(t, NPCS)) return { intent: "npcs_list", argument: null };
  if (has(t, WEATHER)) return { intent: "weather", argument: null };
  if (has(t, RESEARCH)) return { intent: "research", argument: null };
  if (has(t, BUILDINGS)) return { intent: "buildings", argument: null };
  if (has(t, WORLD)) return { intent: "world_status", argument: null };
  if (has(t, THANKS)) return { intent: "thanks", argument: null };
  if (has(t, GREETING)) return { intent: "greeting", argument: null };
  return { intent: "unknown", argument: null };
}
