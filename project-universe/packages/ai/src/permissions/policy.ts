import {
  PERMISSION_SCOPES,
  PermissionLevelSchema,
  type PermissionGrant,
  type PermissionLevel,
  type PermissionScope,
} from "@universe/shared";
import type { AiProvider } from "../providers/types.js";

export type PermissionLevels = Record<PermissionScope, PermissionLevel>;
export type PermissionDecision = "allowed" | "needsApproval" | "denied";

export const PERMISSION_DESCRIPTIONS: Record<PermissionScope, string> = {
  "player.read": "Spielerprofil und Fortschritt lesen",
  "world.read": "Zustand der virtuellen Welt lesen",
  "quests.write": "Quests anlegen und vorschlagen",
  "memory.write": "Erinnerungen über dich speichern",
  "ai.local": "Lokale KI-Modelle (Ollama) verwenden",
  "ai.remote": "Cloud-KI verwenden (kann Kosten verursachen)",
  "external.web": "Webseiten abrufen",
  "external.notifications": "Benachrichtigungen außerhalb der App senden",
};

/** Defaults: internal actions allowed, local AI allowed, paid cloud AI denied, external actions ask. */
export const DEFAULT_PERMISSIONS: PermissionLevels = {
  "player.read": "allow",
  "world.read": "allow",
  "quests.write": "allow",
  "memory.write": "allow",
  "ai.local": "allow",
  "ai.remote": "deny",
  "external.web": "ask",
  "external.notifications": "ask",
};

/** Merge stored (possibly partial/invalid) settings with defaults. */
export function normalizePermissions(stored: unknown): PermissionLevels {
  const levels: PermissionLevels = { ...DEFAULT_PERMISSIONS };
  if (stored && typeof stored === "object") {
    for (const scope of PERMISSION_SCOPES) {
      const parsed = PermissionLevelSchema.safeParse((stored as Record<string, unknown>)[scope]);
      if (parsed.success) levels[scope] = parsed.data;
    }
  }
  return levels;
}

export function checkPermission(levels: PermissionLevels, scope: PermissionScope): PermissionDecision {
  switch (levels[scope]) {
    case "allow":
      return "allowed";
    case "ask":
      return "needsApproval";
    case "deny":
      return "denied";
  }
}

export function scopeForProvider(provider: AiProvider): PermissionScope {
  return provider.local ? "ai.local" : "ai.remote";
}

export function permissionGrants(levels: PermissionLevels): PermissionGrant[] {
  return PERMISSION_SCOPES.map((scope) => ({ scope, level: levels[scope], description: PERMISSION_DESCRIPTIONS[scope] }));
}
