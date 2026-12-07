import { useEffect, useRef, useState } from "react";
import { ClientMessageSchema, ServerEventSchema } from "@universe/shared";
import type {
  DailySummary, MetaResponse, NexusMessage, PlayerView, QuestView, ServerEvent,
  WorldLogEntry, WorldView,
} from "@universe/shared";
import { api, errorText, socketUrl } from "./api.js";

export function upsert<T extends { id: string }>(items: T[], item: T) {
  return items.some((entry) => entry.id === item.id)
    ? items.map((entry) => entry.id === item.id ? item : entry)
    : [...items, item];
}

function reduceWorld(world: WorldView | null, event: ServerEvent): WorldView | null {
  if (event.type === "world.snapshot") {
    const next = event.payload;
    const sameMap = world?.map.tiles === next.map.tiles && world.map.width === next.map.width && world.map.height === next.map.height;
    return sameMap ? { ...next, map: world.map } : next;
  }
  if (!world) return world;
  switch (event.type) {
    case "world.tick": {
      const { time, resources, weather, npcs, buildingsChanged } = event.payload;
      const updates = new Map(npcs.map((npc) => [npc.id, npc]));
      return {
        ...world, time, resources, weather,
        buildings: buildingsChanged.reduce(upsert, world.buildings),
        npcs: world.npcs.map((npc) => {
          const update = updates.get(npc.id);
          return update ? {
            ...npc, position: update.position, mood: update.mood,
            action: update.action === npc.action.type ? npc.action : {
              type: update.action, startedAtTick: time.tick, untilTick: null,
              target: null, targetId: null, reason: "",
            },
          } : npc;
        }),
      };
    }
    case "building.updated":
      return { ...world, buildings: upsert(world.buildings, event.payload.building) };
    case "simulation.state":
      return { ...world, simulation: event.payload };
    case "world.event":
      return {
        ...world,
        activeEvents: event.payload.phase === "started"
          ? upsert(world.activeEvents, event.payload.event)
          : world.activeEvents.filter(({ id }) => id !== event.payload.event.id),
      };
    default:
      return world;
  }
}

export function useUniverse() {
  const [meta, setMeta] = useState<MetaResponse>();
  const [player, setPlayer] = useState<PlayerView>();
  const [world, setWorld] = useState<WorldView | null>(null);
  const [quests, setQuests] = useState<QuestView[]>([]);
  const [messages, setMessages] = useState<NexusMessage[]>([]);
  const [summary, setSummary] = useState<DailySummary>();
  const [log, setLog] = useState<WorldLogEntry[]>([]);
  const [connection, setConnection] = useState<"connecting" | "live" | "offline">("connecting");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [researchVersion, setResearchVersion] = useState(0);
  const refreshTimer = useRef<number | undefined>(undefined);

  function refreshSummary() {
    window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => {
      void api("dailySummary").then(setSummary).catch(() => {});
    }, 350);
  }

  useEffect(() => {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    let socket: WebSocket;
    let retry: number;
    let backoff = 500;
    let receivedWorld = false;
    let lastFrame = 0;
    let playerVersion = 0;
    let questVersion = 0;
    let messageVersion = 0;

    function refresh() {
      const startPlayer = playerVersion;
      const startQuest = questVersion;
      const startMessages = messageVersion;
      void Promise.all([
        api("getPlayer", options).then((value) => {
          if (startPlayer === playerVersion) setPlayer(value);
        }),
        api("listQuests", { ...options, query: { status: "all" } }).then(({ quests }) => {
          if (startQuest === questVersion) setQuests(quests);
        }),
        api("listMessages", options).then(({ messages }) => {
          if (startMessages === messageVersion) setMessages(messages);
        }),
        api("dailySummary", options).then(setSummary),
        api("worldLog", { ...options, query: { limit: 30 } }).then(({ entries }) => {
          setLog((current) => [...new Map([...entries, ...current].map((item) => [item.id, item])).values()]
            .sort((a, b) => b.tick - a.tick).slice(0, 30));
        }),
      ]).then(() => setError("")).catch((failure: unknown) => {
        if (!abort.signal.aborted) setError(errorText(failure));
      });
    }

    function handle(event: ServerEvent) {
      switch (event.type) {
        case "world.snapshot":
          receivedWorld = true;
          setConnection("live");
          break;
        case "player.updated":
          playerVersion += 1;
          setPlayer(event.payload);
          refreshSummary();
          break;
        case "quest.updated":
        case "quest.completed":
          questVersion += 1;
          setQuests((items) => upsert(items, event.payload.quest));
          break;
        case "nexus.message":
          messageVersion += 1;
          setMessages((items) => upsert(items, event.payload).slice(-100));
          break;
        case "world.log":
          setLog((items) => [event.payload, ...items.filter(({ id }) => id !== event.payload.id)].slice(0, 30));
          break;
        case "research.completed":
          setResearchVersion((value) => value + 1);
          break;
      }
      setWorld((current) => reduceWorld(current, event));
    }

    function connect() {
      socket = new WebSocket(socketUrl());
      socket.onopen = () => {
        backoff = 500;
        lastFrame = performance.now();
        refresh();
      };
      socket.onmessage = ({ data }: MessageEvent<string>) => {
        try {
          const parsed = ServerEventSchema.safeParse(JSON.parse(data));
          if (parsed.success) {
            lastFrame = performance.now();
            handle(parsed.data);
          }
        } catch {
          // Invalid frames do not interrupt the connection.
        }
      };
      socket.onclose = () => {
        if (abort.signal.aborted) return;
        setConnection("offline");
        retry = window.setTimeout(connect, backoff);
        backoff = Math.min(backoff * 2, 10000);
      };
    }

    void api("meta", options).then(setMeta).catch((failure: unknown) => {
      if (!abort.signal.aborted) setError(errorText(failure));
    });
    void api("getWorld", options).then((value) => {
      if (!receivedWorld && !abort.signal.aborted) setWorld(value);
    }).catch(() => {});
    refresh();
    connect();
    const refreshInterval = window.setInterval(refresh, 60000);
    const snapshotInterval = window.setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) return;
      if (performance.now() - lastFrame > 60000) socket.close();
      else socket.send(JSON.stringify(ClientMessageSchema.parse({ type: "world.requestSnapshot" })));
    }, 20000);
    return () => {
      abort.abort();
      window.clearTimeout(retry);
      window.clearTimeout(refreshTimer.current);
      window.clearInterval(refreshInterval);
      window.clearInterval(snapshotInterval);
      socket.close();
    };
  }, [attempt]);

  return {
    meta, player, setPlayer, world, quests, setQuests, messages, setMessages,
    summary, log, connection, error, researchVersion, refreshSummary,
    retry: () => setAttempt((value) => value + 1),
  };
}
