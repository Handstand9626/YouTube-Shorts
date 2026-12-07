import type { NexusMemory, NexusMemoryKind } from "@universe/shared";
import { normalize } from "./intents.js";

export interface MemoryDraft {
  kind: NexusMemoryKind;
  content: string;
  importance: number;
}

const PRONOUNS = new Set(["ich", "du", "er", "sie", "es", "wir", "ihr", "man"]);
const POSSESSIVES = /^(mein|meine|meinen|meinem|meiner|meines|dein|deine)$/i;

/**
 * Turns a German subordinate clause ("dass ich morgens am besten lerne") into a main clause
 * ("Ich lerne morgens am besten") by moving the final verb behind the subject. Heuristic: only
 * applied when the clause starts with a pronoun or a possessive + noun; otherwise the text is kept.
 */
export function toMainClause(clause: string): string {
  let text = clause.trim().replace(/[.!?]+$/, "").trim();
  text = text.replace(/^(dass|:)\s+/i, "");
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    const first = words[0]!.toLowerCase();
    const subjectLength = PRONOUNS.has(first) ? 1 : POSSESSIVES.test(first) ? 2 : 0;
    if (subjectLength > 0 && words.length > subjectLength + 1 && /^dass\b/i.test(clause.trim())) {
      const verb = words.pop()!;
      words.splice(subjectLength, 0, verb);
    }
  }
  const sentence = words.join(" ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function classifyMemory(content: string): NexusMemoryKind {
  const t = normalize(content);
  if (/\b(will|moechte|ziel|plane|vorhabe|vorhaben|traum|schaffen)\b/.test(t)) return "goal";
  if (/\b(mag|liebe|lieber|gerne|gern|hasse|bevorzuge|lieblings\w*|nicht leiden)\b/.test(t)) return "preference";
  if (/\b(bin|heisse|habe|arbeite|wohne|studiere|lebe)\b/.test(t)) return "fact";
  return "note";
}

export function memoryFromCommand(argument: string): MemoryDraft | null {
  const content = toMainClause(argument).slice(0, 500);
  if (content.length < 3) return null;
  const kind = classifyMemory(content);
  return { kind, content, importance: kind === "goal" ? 0.8 : 0.6 };
}

/**
 * Passive learning: statements like "Ich mag Tee" or "Mein Ziel ist ein Marathon" are stored
 * automatically when `memory.write` is allowed. Questions are never extracted.
 */
export function extractMemories(text: string): MemoryDraft[] {
  const trimmed = text.trim();
  if (trimmed.endsWith("?")) return [];
  const t = normalize(trimmed);
  const patterns: { pattern: RegExp; kind: NexusMemoryKind; importance: number }[] = [
    { pattern: /^ich (mag|liebe|hasse|bevorzuge) /, kind: "preference", importance: 0.5 },
    { pattern: /^mein (ziel|traum) ist /, kind: "goal", importance: 0.8 },
    { pattern: /^ich (heisse|arbeite als|studiere|wohne in) /, kind: "fact", importance: 0.6 },
  ];
  for (const { pattern, kind, importance } of patterns) {
    if (pattern.test(t)) {
      const content = trimmed.replace(/[.!]+$/, "").slice(0, 500);
      return [{ kind, content: content.charAt(0).toUpperCase() + content.slice(1), importance }];
    }
  }
  return [];
}

const STOP_WORDS = new Set([
  "ich", "du", "dass", "das", "der", "die", "den", "dem", "ein", "eine", "einen", "und", "oder",
  "ist", "bin", "am", "an", "im", "in", "mit", "zu", "von", "mich", "mir", "mein", "meine", "nicht",
  "es", "auf", "fuer", "bitte", "alles", "dir", "was", "wie",
]);

export function keywords(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/** Memories ranked by keyword overlap with `query` (only matches with at least one hit). */
export function searchMemories(memories: readonly NexusMemory[], query: string): NexusMemory[] {
  const terms = keywords(query);
  if (terms.length === 0) return [];
  return memories
    .map((memory) => {
      const words = new Set(keywords(memory.content));
      const score = terms.filter((term) => words.has(term) || [...words].some((w) => w.startsWith(term) || term.startsWith(w))).length;
      return { memory, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.memory.importance - a.memory.importance)
    .map((entry) => entry.memory);
}

/** Most relevant memories for context: importance first, then newest. */
export function topMemories(memories: readonly NexusMemory[], limit: number): NexusMemory[] {
  return [...memories]
    .sort((a, b) => b.importance - a.importance || b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
