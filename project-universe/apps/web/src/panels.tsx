import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowRight, BookOpen, Check, ChevronRight, CircleHelp, Compass, Gem, Hammer,
  Layers3, Orbit, Plus, Send, Sparkles, Trees, Wheat, X,
} from "lucide-react";
import {
  ActivityTypeSchema, BuildingTypeSchema, PermissionScopeSchema, QuestCategorySchema, QuestDifficultySchema,
  QuestRecurrenceSchema, RESOURCE_TYPES,
} from "@universe/shared";
import type {
  ActivityType, BuildingType, ChatResponse, CreateQuestRequest, GetNpcResponse, LogActivityRequest,
  MetaResponse, NexusMessage, NpcThought, PermissionScope, PlacementCandidate, PlayerView, QuestView, WorldView,
} from "@universe/shared";
import { api, errorText } from "./api.js";
import { WorldCanvas } from "./world-canvas.js";

export const recurrenceLabel = { daily: "Täglich", weekly: "Wöchentlich", once: "Einmalig" };
const difficultyLabel = { easy: "Leicht", normal: "Normal", hard: "Schwer" };
const weatherLabel = { clear: "Klar", sunny: "Sonnig", cloudy: "Bewölkt", rain: "Regen", storm: "Sturm", snow: "Schnee" };
const actionLabel = {
  idle: "Rastet", sleep: "Schläft", eat: "Isst", work: "Arbeitet", build: "Baut",
  socialize: "Unterhält sich", wander: "Erkundet die Insel", forage: "Sammelt", goHome: "Geht nach Hause",
};
const resourceIcons = { food: Wheat, wood: Trees, stone: Gem, research: BookOpen };
export const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
export type Selection = { kind: "npc" | "building"; id: string };

export function Panel({ title, icon, action, children, className = "" }: {
  title: string; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return <section className={`panel ${className}`}>
    <header className="panel-heading"><h2>{icon}{title}</h2>{action}</header>
    {children}
  </section>;
}

export function Profile({ player, compact = false }: { player: PlayerView; compact?: boolean }) {
  const { levelProgress: xp } = player;
  return <div className="profile">
    <div className="profile-id">
      <span className="avatar"><Orbit size={31} strokeWidth={1.4} /></span>
      <div><strong>{player.name}</strong><p>{player.titles.find((title) => title.id === player.activeTitle)?.name ?? "Reisende Person"}</p></div>
      <span className="level">LVL {player.level}</span>
    </div>
    <div className="meter-label"><span>Erfahrung</span><strong>{xp.xpForNextLevel ? `${number.format(xp.xpIntoLevel)} / ${number.format(xp.xpForNextLevel)} XP` : "Maximallevel"}</strong></div>
    <progress aria-label="Erfahrung bis zum nächsten Level" value={xp.progress} max={1} />
    {!compact && <div className="profile-stats">
      <div><span>Aether</span><strong>{number.format(player.currency)} Æ</strong></div>
      <div><span>Aktuelle Serie</span><strong>{player.stats.streak.current} Tage</strong></div>
      <div><span>Erfahrung gesamt</span><strong>{number.format(player.totalXp)} XP</strong></div>
    </div>}
  </div>;
}

export function Resources({ world, meta, highlight }: {
  world: WorldView; meta: MetaResponse; highlight?: string;
}) {
  return <div className="resources">
    {RESOURCE_TYPES.map((id) => {
      const Icon = resourceIcons[id];
      return <div className={`resource ${highlight?.includes(id) ? "resource-gain" : ""}`} key={id}>
        <span className={`resource-icon ${id}`}><Icon size={17} /></span>
        <div><span>{meta.resources.find((entry) => entry.id === id)?.label ?? id}</span>
          <strong>{number.format(world.resources[id] ?? 0)}</strong></div>
      </div>;
    })}
  </div>;
}

export function WorldPanel({ world, meta, reduced, selected, onSelect, full, onExpand, highlight }: {
  world: WorldView; meta: MetaResponse; reduced: boolean; selected: Selection | null;
  onSelect: (selection: Selection | null) => void; full: boolean; onExpand: () => void; highlight?: string;
}) {
  const [build, setBuild] = useState<BuildingType | "">("");
  const [candidates, setCandidates] = useState<PlacementCandidate[]>([]);
  const [placement, setPlacement] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [npcDetail, setNpcDetail] = useState<GetNpcResponse>();
  const [thought, setThought] = useState<NpcThought>();
  const [detailError, setDetailError] = useState("");
  const buildDef = meta.buildings.find(({ type }) => type === build);
  const npc = selected?.kind === "npc" ? world.npcs.find(({ id }) => id === selected.id) : undefined;
  const building = selected?.kind === "building" ? world.buildings.find(({ id }) => id === selected.id) : undefined;
  const selectedNpcId = npc?.id;
  const needs = npcDetail?.npc.id === selectedNpcId ? npcDetail?.npc.needs : npc?.needs;

  useEffect(() => {
    if (!selectedNpcId) return;
    const controller = new AbortController();
    const refresh = () => void api("getNpc", { params: { id: selectedNpcId }, signal: controller.signal }).then((detail) => {
      setNpcDetail(detail);
      setDetailError("");
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setDetailError(errorText(failure));
    });
    refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [selectedNpcId]);

  function select(selection: Selection | null) {
    if (selection?.id === selected?.id && selection?.kind === selected?.kind) return;
    setThought(undefined);
    setNpcDetail(undefined);
    setDetailError("");
    onSelect(selection);
  }

  useEffect(() => {
    if (!build) return;
    const controller = new AbortController();
    void api("placements", { query: { type: build }, signal: controller.signal }).then(({ candidates }) => {
      setCandidates(candidates);
      if (!candidates.length) setError("Für dieses Gebäude gibt es gerade keinen geeigneten Bauplatz.");
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(errorText(failure));
    });
    return () => controller.abort();
  }, [build]);

  async function perform(task: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try { await task(); } catch (failure) { setError(errorText(failure)); }
    finally { setBusy(false); }
  }

  function place(x: number, y: number) {
    if (!build || busy) return;
    void perform(async () => {
      const result = await api("placeBuilding", { body: { type: build, x, y } });
      setBuild("");
      setCandidates([]);
      setPlacement("");
      select({ kind: "building", id: result.building.id });
    });
  }

  const clock = [world.time.hour, world.time.minute].map((value) => String(value).padStart(2, "0")).join(":");
  return <section className="panel world-panel">
    <header className="panel-heading">
      <h2><Compass size={18} /> Genesis <span className="heading-divider" /> <span className="world-name">{world.name}</span></h2>
      {!full && <button className="text-button" onClick={onExpand}>Welt öffnen <ArrowRight size={15} /></button>}
      {full && <div className="sim-controls">
        <button disabled={busy} onClick={() => void perform(() => api(world.simulation.paused ? "resumeSimulation" : "pauseSimulation"))}>
          {world.simulation.paused ? "Fortsetzen" : "Pausieren"}
        </button>
        <select aria-label="Simulationsgeschwindigkeit" value={world.simulation.speed || 1} disabled={busy}
          onChange={(event) => {
            const speed = meta.simSpeeds.find((value) => value === Number(event.currentTarget.value));
            if (speed) void perform(() => api("setSpeed", { body: { speed } }));
          }}>
          {meta.simSpeeds.filter(Boolean).map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </div>}
    </header>
    <div className="world-stage">
      <WorldCanvas world={world} reduced={reduced} selected={selected} candidates={candidates}
        onSelect={select} onTile={({ x, y }) => setPlacement(`${x},${y}`)} />
      <div className="world-overlay"><span><span className="signal" /> {world.simulation.paused ? "Pausiert" : "Simulation"}</span>
        <span>Tag {world.time.day + 1} / {clock}</span></div>
      <div className="world-caption"><span>{world.npcs.length} Bewohner</span>
        <span>{weatherLabel[world.weather.current]} · {number.format(world.weather.temperature)} °C</span></div>
    </div>
    <Resources world={world} meta={meta} highlight={highlight} />
    {full && <div className="world-interaction">
      <label>Bewohner<select aria-label="Bewohner" value={npc?.id ?? ""} onChange={(e) => select(e.target.value ? { kind: "npc", id: e.target.value } : null)}>
        <option value="">Bewohner auswählen</option>{world.npcs.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Gebäude<select aria-label="Gebäude" value={building?.id ?? ""} onChange={(e) => select(e.target.value ? { kind: "building", id: e.target.value } : null)}>
        <option value="">Gebäude ansehen</option>{world.buildings.map(({ id, type, x, y }) =>
          <option key={id} value={id}>{meta.buildings.find((entry) => entry.type === type)?.name} ({x}, {y})</option>)}
      </select></label>
      <label>Bauprojekt<select aria-label="Bauprojekt" value={build} onChange={(e) => {
        const value = BuildingTypeSchema.safeParse(e.target.value);
        setCandidates([]);
        setError("");
        setPlacement("");
        setBuild(value.success ? value.data : "");
      }}>
        <option value="">Gebäude auswählen</option>{meta.buildings.map(({ type, name }) => <option key={type} value={type}>{name}</option>)}
      </select></label>
      {buildDef && <div className="placement">
        <p>{buildDef.description} · Kosten {meta.resources.filter(({ id }) => buildDef.cost[id])
          .map(({ id, label }) => `${buildDef.cost[id]} ${label}`).join(", ")}</p>
        <label>Bauplatz<select aria-label="Bauplatz" value={placement} onChange={(e) => setPlacement(e.target.value)}>
          <option value="">Auf der Karte oder hier auswählen</option>
          {candidates.map(({ x, y, efficiency }) => <option key={`${x},${y}`} value={`${x},${y}`}>{x}, {y} · {Math.round(efficiency * 100)} % Effizienz</option>)}
        </select></label>
        <button className="primary" disabled={!placement || busy} onClick={() => {
          const candidate = candidates.find(({ x, y }) => `${x},${y}` === placement);
          if (candidate) place(candidate.x, candidate.y);
        }}><Hammer size={15} /> Bauen</button>
      </div>}
      {error && <p className="error placement" role="alert">{error}</p>}
    </div>}
    {npc && <div className="world-detail">
      <header><h3>{npc.name}</h3><button aria-label="Bewohnerdetails schließen" onClick={() => select(null)}><X size={15} /></button></header>
      <p>{meta.professions.find(({ id }) => id === npc.profession)?.label ?? npc.profession} · {npc.age} Jahre · {actionLabel[npc.action.type]} · {Math.round(npc.mood)} % Stimmung</p>
      {needs && <div className="need-grid">{([
        ["Sättigung", needs.hunger], ["Energie", needs.energy],
        ["Soziales", needs.social], ["Komfort", needs.comfort],
      ] as const).map(([label, value]) => <div key={label}><div className="meter-label">{label}<span>{Math.round(value)} %</span></div>
        <progress value={value} max={100} aria-label={label} /></div>)}</div>}
      {npcDetail?.npc.id === npc.id && <details><summary>Persönlichkeit, Beziehungen und Erinnerungen</summary>
        <dl className="personality">{Object.entries({
          Offenheit: npcDetail.npc.personality.openness,
          Gewissenhaftigkeit: npcDetail.npc.personality.conscientiousness,
          Extraversion: npcDetail.npc.personality.extraversion,
          Verträglichkeit: npcDetail.npc.personality.agreeableness,
          Empfindsamkeit: npcDetail.npc.personality.neuroticism,
        }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{Math.round(value * 100)} %</dd></div>)}</dl>
        <ul>{npcDetail.npc.relationships.slice(0, 5).map((relationship) => <li key={relationship.npcId}>
          {npcDetail.relationshipNames[relationship.npcId] ?? relationship.npcId} · Zuneigung {Math.round(relationship.affinity)}
        </li>)}</ul>
        <ul>{npcDetail.npc.memories.slice(-5).reverse().map((memory, index) => <li key={index}>{memory.text}</li>)}</ul>
      </details>}
      <button disabled={busy} onClick={() => void perform(async () => {
        setThought(await api("getNpcThought", { params: { id: npc.id } }));
      })}>Gedanken ansehen</button>
      {thought?.npcId === npc.id && <p className="thought">{thought.text}</p>}
      {detailError && <p role="alert" className="error">{detailError}</p>}
      {!full && error && <p role="alert" className="error">{error}</p>}
    </div>}
    {building && <div className="world-detail">
      <header><h3>{meta.buildings.find(({ type }) => type === building.type)?.name}</h3>
        <button aria-label="Gebäudedetails schließen" onClick={() => select(null)}><X size={15} /></button></header>
      <p>{building.status === "active" ? "In Betrieb" : "Im Bau"} · {building.workerIds.length} Beschäftigte · {building.residentIds.length} Bewohner</p>
      <progress aria-label="Baufortschritt" value={building.progress} max={building.workRequired} />
    </div>}
  </section>;
}

export function QuestList({ quests, meta, compact, onComplete, onCreate, pending }: {
  quests: QuestView[]; meta: MetaResponse; compact?: boolean;
  onComplete: (quest: QuestView) => Promise<void>;
  onCreate: (body: CreateQuestRequest) => Promise<boolean>;
  pending: string | null;
}) {
  const [filter, setFilter] = useState("all");
  const [creating, setCreating] = useState(false);
  const visible = compact ? quests.filter((quest) => quest.available).slice(0, 3)
    : quests.filter((quest) => filter === "all" ? quest.status !== "archived"
      : filter === "done" ? quest.completedThisPeriod || quest.status === "completed" : quest.recurrence === filter);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const category = QuestCategorySchema.parse(form.get("category"));
    const difficulty = QuestDifficultySchema.parse(form.get("difficulty"));
    const recurrence = QuestRecurrenceSchema.parse(form.get("recurrence"));
    if (await onCreate({ title: String(form.get("title")), description: String(form.get("description")), category, difficulty, recurrence })) {
      setCreating(false);
    }
  }
  return <>
    {!compact && <div className="quest-tools">
      <div className="tabs" aria-label="Questfilter">
        {Object.entries({ all: "Alle", ...recurrenceLabel, done: "Erledigt" }).map(([value, label]) =>
          <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      <button className="primary" aria-expanded={creating} onClick={() => setCreating(!creating)}><Plus size={16} /> Neue Quest</button>
    </div>}
    {creating && <form className="form-grid" onSubmit={(event) => void submit(event)}>
      <label>Questname<input name="title" required maxLength={120} /></label>
      <label>Beschreibung<input name="description" maxLength={1000} /></label>
      <label>Wiederholung<select name="recurrence">{Object.entries(recurrenceLabel).map(([value, label]) =>
        <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Schwierigkeit<select name="difficulty" defaultValue="normal">{Object.entries(difficultyLabel).map(([value, label]) =>
        <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Kategorie<select name="category"><option value="general">Allgemein</option>
        {meta.activityTypes.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
      <button className="primary" disabled={pending !== null}>Quest anlegen</button>
    </form>}
    <ul className="quests">
      {visible.map((quest) => <li key={quest.id} className={quest.available ? "" : "quest-done"}>
        <span className="quest-icon">{quest.completedThisPeriod ? <Check size={18} /> : <Layers3 size={17} />}</span>
        <div className="quest-copy"><strong>{quest.title}</strong><span>{recurrenceLabel[quest.recurrence]} · {difficultyLabel[quest.difficulty]}
          {quest.completedThisPeriod ? " · Erledigt" : quest.status === "expired" ? " · Abgelaufen" : ""}</span>
          {!compact && quest.description && <p>{quest.description}</p>}
          {!compact && <span>{meta.resources.filter(({ id }) => quest.reward.resources[id])
            .map(({ id, label }) => `+${quest.reward.resources[id]} ${label}`).join(" · ")}</span>}
        </div>
        <strong className="xp">+{quest.reward.xp} XP</strong>
        <button className="quest-complete" disabled={!quest.available || pending !== null}
          aria-label={`Quest abschließen: ${quest.title}`} onClick={() => void onComplete(quest)}>
          {quest.completedThisPeriod ? <Check size={16} /> : <ChevronRight size={17} />}
        </button>
      </li>)}
      {!visible.length && <li className="empty">Keine Quests in dieser Ansicht.</li>}
    </ul>
  </>;
}

export function ActivityForm({ meta, onSubmit, busy }: {
  meta: MetaResponse; onSubmit: (activity: Omit<LogActivityRequest, "idempotencyKey">) => Promise<boolean>; busy: boolean;
}) {
  const [type, setType] = useState<ActivityType>("programming");
  const count = type === "personalTask";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const fields = new FormData(element);
    const amount = Number(fields.get("amount"));
    if (await onSubmit({ type, ...(count ? { count: amount } : { minutes: amount }), note: String(fields.get("note")) })) {
      element.reset();
    }
  }
  return <form className="activity-form" onSubmit={(event) => void submit(event)}>
    <label>Aktivität<select value={type} onChange={(event) => setType(ActivityTypeSchema.parse(event.target.value))}>
      {meta.activityTypes.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
    </select></label>
    <label>{count ? "Anzahl" : "Minuten"}<input name="amount" key={type} type="number" min={1} max={count ? 50 : 600}
      defaultValue={count ? 1 : 30} required /></label>
    <label className="activity-note">Notiz (optional)<input name="note" maxLength={500} /></label>
    <button className="primary" disabled={busy}>Aktivität speichern</button>
  </form>;
}

export function Orb({ state }: { state: "idle" | "thinking" | "speaking" }) {
  return <div className={`orb-visual ${state}`} aria-hidden="true">
    <span className="orb-ring" /><span className="orb-ring ring-second" /><span className="orb-core" /><Sparkles size={26} />
  </div>;
}

export function NexusChat({ messages, onMessage, onCreate, onNavigate, onPermission }: {
  messages: NexusMessage[];
  onMessage: (message: string) => Promise<ChatResponse | undefined>;
  onCreate: (body: CreateQuestRequest) => Promise<boolean>;
  onNavigate: (route: string) => void;
  onPermission: (scope: PermissionScope) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "thinking" | "speaking">("idle");
  const [suggestions, setSuggestions] = useState<Record<string, ChatResponse["suggestions"]>>({});
  const [accepted, setAccepted] = useState<string[]>([]);
  const [permissionBusy, setPermissionBusy] = useState<string | null>(null);
  const transcript = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, state]);

  useEffect(() => {
    if (state !== "speaking") return;
    const timer = window.setTimeout(() => setState("idle"), 1200);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function send(message: string) {
    if (!message.trim() || state === "thinking") return;
    setState("thinking");
    const result = await onMessage(message.trim());
    if (result) {
      setText("");
      setSuggestions((items) => ({ ...items, [result.reply.id]: result.suggestions }));
    }
    setState(result ? "speaking" : "idle");
  }

  return <div className="nexus-chat">
    <div className="nexus-chat-brand"><Orb state={state} /><p aria-live="polite">
      {state === "thinking" ? "Nexus denkt nach" : state === "speaking" ? "Nexus antwortet" : "Nexus ist bereit"}
    </p></div>
    <div className="transcript" ref={transcript} role="log" aria-label="Chatverlauf">
      {!messages.length && <p className="empty"><CircleHelp size={17} /> Frag Nexus nach deiner Insel oder nach deinen Quests.</p>}
      {messages.map((message) => <article key={message.id} className={`message ${message.role}`}>
        <small>{message.role === "user" ? "Du" : "Nexus"}</small><p>{message.content}</p>
        {message.actions.map((action, index) => {
          const key = `${message.id}-${index}`;
          const route = action.payload.route;
          if (action.type === "navigate" && typeof route === "string") return <button key={key} onClick={() => onNavigate(route)}>{action.label}</button>;
          if (action.type === "questSuggested") {
            const index = action.payload.index;
            const draft = typeof index === "number" ? suggestions[message.id]?.[index] : undefined;
            return draft && <button key={key} disabled={accepted.includes(key)} onClick={() => {
              void onCreate(draft).then((success) => { if (success) setAccepted((items) => [...items, key]); });
            }}>{accepted.includes(key) ? "Quest angenommen" : action.label}</button>;
          }
          const scope = PermissionScopeSchema.safeParse(action.payload.scope);
          if (action.type === "permissionRequired" && scope.success) return <button key={key} disabled={permissionBusy === key || accepted.includes(key)}
            onClick={() => {
              setPermissionBusy(key);
              void onPermission(scope.data).then((success) => {
                if (success) setAccepted((items) => [...items, key]);
              }).finally(() => setPermissionBusy(null));
            }}>{accepted.includes(key) ? "Erlaubt" : action.label}</button>;
          return <span className="message-action" key={key}>{action.label}</span>;
        })}
      </article>)}
    </div>
    <div className="quick-actions">{["Wie war mein Tag?", "Wie geht es der Insel?", "Schlag mir eine Quest vor"].map((item) =>
      <button key={item} disabled={state === "thinking"} onClick={() => void send(item)}>{item}</button>)}</div>
    <form className="chat-input" onSubmit={(event) => { event.preventDefault(); void send(text); }}>
      <input aria-label="Nachricht an Nexus" placeholder="Nexus eine Frage stellen…" value={text}
        maxLength={2000} onChange={(event) => setText(event.target.value)} />
      <button className="primary" aria-label="Nachricht senden" disabled={!text.trim() || state === "thinking"}><Send size={17} /></button>
    </form>
  </div>;
}
