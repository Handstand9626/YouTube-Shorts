import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity, ArrowRight, BarChart3, Boxes, ChartNoAxesCombined, CircleUserRound, ClipboardList, Compass,
  Crosshair, FlaskConical, Gauge, LayoutGrid, Network, Orbit, Radio, Settings, Sparkles, Trophy, X, Zap,
} from "lucide-react";
import { RESOURCE_TYPES, SetResearchRequestSchema } from "@universe/shared";
import type {
  AchievementView, CreateQuestRequest, LogActivityRequest, NexusMemory, PermissionScope,
  RewardOutcome, QuestView, ResearchResponse,
} from "@universe/shared";
import { api, ApiError, errorText } from "./api.js";
import { upsert, useUniverse } from "./live.js";
import {
  ActivityForm, NexusChat, number, Orb, Panel, Profile, QuestList, Resources, WorldPanel,
} from "./panels.js";
import type { Selection } from "./panels.js";
import { Radar } from "./radar.js";
import "./style.css";

const navigation = [
  { path: "/", label: "Command Center", icon: LayoutGrid, group: "Übersicht" },
  { path: "/nexus", label: "Nexus", icon: Sparkles, group: "Übersicht" },
  { path: "/profile", label: "Charakter", icon: CircleUserRound, group: "Evolve" },
  { path: "/quests", label: "Quests", icon: ClipboardList, group: "Evolve" },
  { path: "/skills", label: "Fähigkeiten", icon: Network, group: "Evolve" },
  { path: "/inventory", label: "Inventar", icon: Boxes, group: "Evolve" },
  { path: "/achievements", label: "Erfolge", icon: Trophy, group: "Evolve" },
  { path: "/statistics", label: "Statistik", icon: ChartNoAxesCombined, group: "Evolve" },
  { path: "/world", label: "Welt", icon: Compass, group: "Genesis & Origin" },
  { path: "/world/research", label: "Zivilisation", icon: FlaskConical, group: "Genesis & Origin" },
  { path: "/settings", label: "Einstellungen", icon: Settings, group: "System" },
] as const;
type Page = typeof navigation[number]["path"];

function currentRoute() {
  return location.hash.slice(1) || "/";
}

function motionSetting() {
  try { return localStorage.getItem("universe-reduced-motion") === "true"; }
  catch { return false; }
}

function App() {
  const live = useUniverse();
  const { meta, player, world } = live;
  const [route, setRoute] = useState(currentRoute);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reward, setReward] = useState<RewardOutcome>();
  const [research, setResearch] = useState<ResearchResponse>();
  const [achievements, setAchievements] = useState<AchievementView[]>([]);
  const [memories, setMemories] = useState<NexusMemory[]>([]);
  const [floating, setFloating] = useState(false);
  const [reduced, setReduced] = useState(motionSetting);
  const [systemReduced, setSystemReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const inFlight = useRef(false);
  const rewardKeys = useRef(new Map<string, string>());
  const toastTimer = useRef(0);

  const page: Page = route.startsWith("/world/npcs/") ? "/world" : route === "/nexus/memories" ? "/nexus"
    : navigation.find(({ path }) => path === route)?.path ?? "/";
  const current = navigation.find(({ path }) => path === page)!;

  useEffect(() => {
    const handle = () => {
      const next = currentRoute();
      setRoute(next);
      setError("");
      if (next.startsWith("/world/npcs/")) setSelected({ kind: "npc", id: next.slice("/world/npcs/".length) });
    };
    handle();
    window.addEventListener("hashchange", handle);
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const changeMotion = (event: MediaQueryListEvent) => setSystemReduced(event.matches);
    media.addEventListener("change", changeMotion);
    return () => {
      window.removeEventListener("hashchange", handle);
      media.removeEventListener("change", changeMotion);
      window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const fail = (failure: unknown) => { if (!controller.signal.aborted) setError(errorText(failure)); };
    if (page === "/world/research") {
      const refresh = () => void api("getResearch", options).then(setResearch).catch(fail);
      refresh();
      const timer = window.setInterval(refresh, 5000);
      return () => { controller.abort(); window.clearInterval(timer); };
    }
    if (page === "/achievements") void api("listAchievements", options).then(({ achievements }) => setAchievements(achievements)).catch(fail);
    if (route === "/nexus/memories") void api("listMemories", options).then(({ memories }) => setMemories(memories)).catch(fail);
    return () => controller.abort();
  }, [page, route, live.researchVersion, player?.achievements.length]);

  function navigate(next: string) {
    if (!navigation.some(({ path }) => path === next) && !next.startsWith("/world/npcs/") && next !== "/nexus/memories") return;
    if (next === "/nexus") setFloating(false);
    location.hash = next;
    window.scrollTo(0, 0);
  }

  async function run<T>(name: string, operation: () => Promise<T>): Promise<T | undefined> {
    if (inFlight.current) return undefined;
    inFlight.current = true;
    setPending(name);
    setError("");
    try { return await operation(); }
    catch (failure) { setError(errorText(failure)); return undefined; }
    finally { inFlight.current = false; setPending(null); }
  }

  function showReward(outcome: RewardOutcome) {
    live.setPlayer((old) => old && old.version > outcome.player.version ? old : outcome.player);
    live.refreshSummary();
    setNotice("");
    setReward(outcome);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setReward(undefined), 6500);
  }

  async function writeReward<T>(operation: string, send: (idempotencyKey: string) => Promise<T>) {
    // Preserve the key for an ambiguous response, even if the player changes views.
    const key = rewardKeys.current.get(operation) ?? crypto.randomUUID();
    rewardKeys.current.set(operation, key);
    try {
      const result = await send(key);
      rewardKeys.current.delete(operation);
      return result;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status < 500 && ![408, 429].includes(failure.status)) {
        rewardKeys.current.delete(operation);
      }
      throw failure;
    }
  }

  async function complete(quest: QuestView) {
    await run(quest.id, async () => {
      const result = await writeReward(`quest:${quest.id}:${quest.periodKey}`, (idempotencyKey) =>
        api("completeQuest", { params: { id: quest.id }, body: { idempotencyKey } }));
      live.setQuests((items) => upsert(items, result.quest));
      if (!result.replayed) showReward(result.outcome);
      else setNotice("Der Questabschluss wurde bereits gespeichert.");
    });
  }

  async function activity(body: Omit<LogActivityRequest, "idempotencyKey">) {
    return Boolean(await run("activity", async () => {
      const result = await writeReward(`activity:${JSON.stringify(body)}`, (idempotencyKey) =>
        api("logActivity", { body: { ...body, idempotencyKey } }));
      if (!result.replayed) showReward(result.outcome);
      else setNotice("Die Aktivität wurde bereits gespeichert.");
      return true;
    }));
  }

  async function createQuest(body: CreateQuestRequest) {
    return Boolean(await run("create", async () => {
      const result = await api("createQuest", { body });
      live.setQuests((items) => upsert(items, result));
      setNotice("Quest angelegt.");
      return true;
    }));
  }

  async function sendMessage(message: string) {
    return run("chat", async () => {
      const result = await api("chat", { body: { message } });
      live.setMessages((items) => upsert(upsert(items, result.userMessage), result.reply).slice(-100));
      return result;
    });
  }

  async function allowPermission(scope: PermissionScope) {
    return Boolean(await run("permission", async () => {
      await api("updatePermission", { params: { scope }, body: { level: "allow" } });
      return true;
    }));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    await run("settings", async () => {
      const updated = await api("updatePlayer", { body: {
        name: String(values.get("name")), activeTitle: String(values.get("title")) || null,
      } });
      live.setPlayer(updated);
      setNotice("Profil gespeichert.");
    });
  }

  const highlighted = reward && RESOURCE_TYPES.filter((id) => reward.granted.resources[id]).join(",");
  const worldPanel = (full: boolean) => world && meta && <WorldPanel world={world} meta={meta} full={full}
    reduced={reduced || systemReduced} selected={selected} onSelect={setSelected} onExpand={() => navigate("/world")} highlight={highlighted} />;
  const chat = () => <NexusChat messages={live.messages} onMessage={sendMessage} onCreate={createQuest}
    onNavigate={navigate} onPermission={allowPermission} />;
  const attributes = () => player && meta && <div className="attribute-list">
    {meta.attributes.map(({ id, label, description }) => {
      const attribute = player.attributes[id];
      return <div key={id}><div className="meter-label"><span title={description}>{label}</span>
        <strong>Lvl {attribute.level} · {attribute.xp} XP</strong></div>
        <progress value={attribute.xp - 50 * (attribute.level - 1) ** 2}
          max={50 * (2 * attribute.level - 1)} aria-label={label} /></div>;
    })}
  </div>;
  const quests = (compact: boolean) => meta && <QuestList quests={live.quests} meta={meta} compact={compact}
    onComplete={complete} onCreate={createQuest} pending={pending} />;
  const chronicle = () => <Panel title="Weltchronik" icon={<Radio size={17} />}>
    {world?.activeEvents.map(({ id, title, description }) => <article className="world-event" key={id}><strong>{title}</strong><p>{description}</p></article>)}
    <ul className="log-list">{live.log.slice(0, page === "/" ? 3 : 20).map((entry) => <li key={entry.id}>
      <span className="log-dot" /><span>{entry.message}</span>
    </li>)}</ul>
    {!world?.activeEvents.length && !live.log.length && <p className="empty">Die Weltchronik ist noch leer.</p>}
  </Panel>;

  return <div className={`layout ${reduced || systemReduced ? "reduce-motion" : ""}`}>
    <aside className="sidebar">
      <a className="brand" href="#/" aria-label="Project Universe, Startseite">
        <span className="brand-icon"><Orbit size={30} strokeWidth={1.5} /></span>
        <span>PROJECT <strong>UNIVERSE</strong></span>
      </a>
      <nav aria-label="Hauptnavigation">
        {[...new Set(navigation.map((entry) => entry.group))].map((group) => <div className="nav-group" key={group}>
          <div className="nav-label">{group}</div>
          {navigation.filter((entry) => entry.group === group).map(({ path, label, icon: Icon }) =>
            <a key={path} href={`#${path}`} aria-current={page === path ? "page" : undefined}><Icon size={17} />{label}</a>)}
        </div>)}
      </nav>
      {player && <div className="rail-player"><span className="avatar"><Crosshair size={19} /></span>
        <div><strong>{player.name}</strong><span>Level {player.level}</span></div></div>}
    </aside>
    <div className="workspace">
      <header className="topbar"><span className="breadcrumb"><current.icon size={16} /> {current.label}</span>
        <span className={`connection ${live.connection}`} role="status"><span className="signal" />
          {live.connection === "live" ? "Live verbunden" : live.connection === "offline" ? "Verbindung unterbrochen" : "Verbindung wird aufgebaut"}</span>
      </header>
      <main>
        {page === "/" ? <header className="intro">
          <div className="eyebrow"><span /> COMMAND CENTER</div>
          <h1>Willkommen, <em>{player?.name ?? "Reisende Person"}</em></h1>
          <p>Deine Fortschritte lassen eine Welt wachsen.</p>
        </header> : <header className="intro"><h1>{current.label}</h1></header>}
        {(live.error || error) && <div className="error banner" role="alert">
          <span>{error || live.error}</span>{live.error && <button onClick={live.retry}>Neu verbinden</button>}
          {error && <button aria-label="Fehler schließen" onClick={() => setError("")}><X size={15} /></button>}
        </div>}
        {(!meta || !player || !world) && !live.error && <p className="loading" role="status">Die Welt und dein Profil werden geladen …</p>}
        {meta && player && world && <>
          {page === "/" && <>
            <div className="dashboard">
              <div>{worldPanel(false)}</div>
              <div className="dashboard-rail">
                <Panel title="Charakter" icon={<CircleUserRound size={17} />}
                  action={<button className="icon-button" aria-label="Charakter öffnen" onClick={() => navigate("/profile")}><ArrowRight size={17} /></button>}
                  className={reward ? "profile-gain" : ""}><Profile player={player} />
                </Panel>
                <Panel title="Aktive Quests" icon={<ClipboardList size={17} />}
                  action={<button className="text-button" onClick={() => navigate("/quests")}>Alle <ArrowRight size={14} /></button>}>{quests(true)}</Panel>
                <Panel title="Nexus" icon={<Sparkles size={17} />} className="nexus-preview">
                  <div className="nexus-preview-body"><Orb state="idle" /><div>
                    <strong>Tagesbriefing</strong><p>{live.summary
                      ? `${live.summary.xpGained} XP · ${live.summary.questsCompleted.length} Quests heute`
                      : "Tagesübersicht wird geladen …"}</p>
                    <button className="text-button" onClick={() => navigate("/nexus")}>Nexus öffnen <ArrowRight size={14} /></button>
                  </div></div>
                </Panel>
              </div>
            </div>
            <div className="secondary-grid">
              <Panel title="Attribute" icon={<Gauge size={17} />}>{attributes()}</Panel>
              {chronicle()}
              <Panel title="Tagesübersicht" icon={<Activity size={17} />}>
                <p className="summary-text">{live.summary?.text ?? "Tagesübersicht wird geladen …"}</p>
                <button className="text-button" onClick={() => navigate("/quests")}>Aktivität erfassen <ArrowRight size={15} /></button>
              </Panel>
            </div>
          </>}
          {page === "/world" && <div className="page-stack">{worldPanel(true)}{chronicle()}</div>}
          {page === "/quests" && <div className="page-stack"><Panel title="Questlog" icon={<ClipboardList size={18} />}>{quests(false)}</Panel>
            <Panel title="Aktivität erfassen" icon={<Activity size={18} />}><ActivityForm meta={meta} onSubmit={activity} busy={pending !== null} /></Panel></div>}
          {page === "/profile" && <div className="page-stack">
            <Panel title="Spielerprofil" icon={<CircleUserRound size={18} />}><Profile player={player} /></Panel>
            <Panel title="Attribute" icon={<Gauge size={18} />}>
              <div className="attribute-profile"><Radar player={player} meta={meta} />{attributes()}</div>
            </Panel>
          </div>}
          {page === "/skills" && <Panel title="Attributentwicklung" icon={<Network size={18} />}>{attributes()}
            <p className="muted footnote">Der Skilltree mit freischaltbaren Perks ist für Phase 2 vorgesehen.</p>
          </Panel>}
          {page === "/inventory" && <Panel title="Ausrüstung und Gegenstände" icon={<Boxes size={18} />}>
            {!player.inventory.length && <p className="empty">Dein Inventar ist leer.</p>}
            <ul className="item-list">{player.inventory.map((item) => <li key={item.itemId}>
              <Boxes size={21} /><div><strong>{item.name} ×{item.quantity}</strong><p>{item.description}</p></div>
              {item.consumable && <button className="primary" disabled={pending !== null} onClick={() => void run("inventory", async () => {
                const result = await api("useItem", { params: { itemId: item.itemId } });
                live.setPlayer(result.player);
                setNotice(result.message);
              })}>Verwenden</button>}
            </li>)}</ul>
          </Panel>}
          {page === "/achievements" && <Panel title="Erfolgsübersicht" icon={<Trophy size={18} />}>
            <ul className="item-list">{achievements.map((item) => <li key={item.id}><Trophy size={19} />
              <div><strong>{item.name}</strong><p>{item.description}</p></div>
              <span className={item.unlockedAt ? "success" : "muted"}>{item.unlockedAt ? "Freigeschaltet" : "Offen"}</span>
            </li>)}</ul>
          </Panel>}
          {page === "/statistics" && <div className="page-stack">
            <Panel title="Aktivität und Fortschritt" icon={<BarChart3 size={18} />}><Profile player={player} />
              <dl className="stat-list"><div><dt>Quests abgeschlossen</dt><dd>{player.stats.questsCompleted}</dd></div>
                <div><dt>Aktivitäten erfasst</dt><dd>{player.stats.activitiesLogged}</dd></div>
                <div><dt>Längste Serie</dt><dd>{player.stats.streak.best} Tage</dd></div>
                {meta.activityTypes.filter(({ id }) => player.stats.minutesByActivity[id]).map(({ id, label }) =>
                  <div key={id}><dt>{label}</dt><dd>{player.stats.minutesByActivity[id]} Min.</dd></div>)}</dl>
            </Panel>
            <Panel title="Ressourcen an die Insel" icon={<Compass size={18} />}><dl className="stat-list">
              {meta.resources.map(({ id, label }) => <div key={id}><dt>{label}</dt><dd>{number.format(player.stats.resourcesContributed[id] ?? 0)}</dd></div>)}
            </dl></Panel>
          </div>}
          {page === "/world/research" && <div className="page-stack">
            <Panel title={world.name} icon={<Compass size={18} />} action={<button className="text-button" onClick={() => navigate("/world")}>Karte öffnen <ArrowRight size={15} /></button>}>
              <Resources world={world} meta={meta} />
              <dl className="stat-list"><div><dt>Bevölkerung</dt><dd>{world.npcs.length} / {world.settlement.housingCapacity} Wohnplätze</dd></div>
                <div><dt>Stimmung</dt><dd>{Math.round(world.npcs.reduce((sum, npc) => sum + npc.mood, 0) / Math.max(1, world.npcs.length))} %</dd></div>
                <div><dt>Gemeinschaftskasse</dt><dd>{number.format(world.economy.treasury)}</dd></div>
                {meta.resources.map(({ id, label }) => <div key={id}><dt>{label} · Produktion gestern</dt>
                  <dd>{number.format(world.settlement.productionLastDay[id] ?? 0)}</dd></div>)}</dl>
            </Panel>
            <Panel title="Forschung" icon={<FlaskConical size={18} />}>
              {!research && <p className="loading">Forschung wird geladen …</p>}
              <ul className="item-list">{research?.techs.map((tech) => <li key={tech.id}>
                <FlaskConical size={18} /><div><strong>{tech.name}</strong><p>{tech.description}</p>
                  <progress value={tech.progress} max={tech.cost} aria-label={tech.name} />
                  {!!tech.requires.length && <p>Benötigt {tech.requires.map((id) => meta.techs.find((entry) => entry.id === id)?.name ?? id).join(", ")}</p>}
                </div>
                {tech.status === "available" ? <button className="primary" disabled={pending !== null} onClick={() => void run("research", async () => {
                  setResearch(await api("setResearch", { body: SetResearchRequestSchema.parse({ techId: tech.id }) }));
                })}>Erforschen</button> : <span className="muted">{tech.status === "unlocked" ? "Erforscht" : tech.status === "active" ? "Aktiv" : "Gesperrt"}</span>}
              </li>)}</ul>
            </Panel>{chronicle()}
          </div>}
          {page === "/settings" && <div className="page-stack">
            <Panel title="Profil bearbeiten" icon={<CircleUserRound size={18} />}>
              <form className="form-grid" onSubmit={(event) => void saveProfile(event)}>
                <label>Name<input name="name" defaultValue={player.name} maxLength={60} required /></label>
                <label>Aktiver Titel<select name="title" defaultValue={player.activeTitle ?? ""}><option value="">Kein Titel</option>
                  {player.titles.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
                <button className="primary" disabled={pending !== null}>Profil speichern</button>
              </form>
            </Panel>
            <Panel title="Barrierefreiheit" icon={<Settings size={18} />}>
              <label className="toggle"><input type="checkbox" checked={reduced} onChange={(event) => {
                const value = event.target.checked;
                setReduced(value);
                try { localStorage.setItem("universe-reduced-motion", String(value)); } catch { /* Optional persistence. */ }
              }} /> Animationen reduzieren</label>
              <p className="muted">Die Systemeinstellung für reduzierte Bewegung wird ebenfalls berücksichtigt.</p>
            </Panel>
          </div>}
          {page === "/nexus" && <div className="page-stack">
            <Panel title="Nexus-Assistent" icon={<Sparkles size={18} />}
              action={<button className="text-button" onClick={() => navigate(route === "/nexus/memories" ? "/nexus" : "/nexus/memories")}>
                {route === "/nexus/memories" ? "Zum Chat" : "Erinnerungen"} <ArrowRight size={15} />
              </button>}>
              {route === "/nexus/memories" ? <ul className="item-list">
                {memories.map((item) => <li key={item.id}><Sparkles size={17} /><div>{item.content}</div>
                  <button disabled={pending !== null} onClick={() => void run("memory", async () => {
                    await api("deleteMemory", { params: { id: item.id } });
                    setMemories((items) => items.filter(({ id }) => id !== item.id));
                  })}>Löschen</button></li>)}
                {!memories.length && <li className="empty">Nexus hat noch keine Erinnerungen gespeichert.</li>}
              </ul> : chat()}
            </Panel>
          </div>}
        </>}
      </main>
    </div>
    {meta && page !== "/nexus" && <div className="floating-nexus">
      {floating && <Panel title="Nexus" icon={<Sparkles size={17} />}
        action={<button aria-label="Nexus-Chat schließen" onClick={() => setFloating(false)}><X size={16} /></button>}>
        {error && <p className="error" role="alert">{error}</p>}{chat()}
      </Panel>}
      <button className="nexus-trigger" aria-expanded={floating} aria-label={floating ? "Nexus schließen" : "Nexus öffnen"} onClick={() => setFloating(!floating)}>
        <Sparkles size={23} />
      </button>
    </div>}
    {(reward || notice) && <div className={`toast ${reward && reward.levelAfter > reward.levelBefore ? "level-up" : ""}`} role="status">
      <Zap size={24} /><div><strong>{reward ? reward.levelAfter > reward.levelBefore ? `Level ${reward.levelAfter} erreicht` : "Belohnung erhalten" : notice}</strong>
        {reward && <p>+{reward.granted.xp} XP · +{reward.granted.currency} Æ
          {meta?.resources.filter(({ id }) => reward.granted.resources[id]).map(({ id, label }) =>
            ` · +${reward.granted.resources[id]} ${label}`).join("")}</p>}</div>
      <button aria-label="Meldung schließen" onClick={() => { setReward(undefined); setNotice(""); }}><X size={17} /></button>
    </div>}
  </div>;
}

createRoot(document.getElementById("root")!).render(<App />);
