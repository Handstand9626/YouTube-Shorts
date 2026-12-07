import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Expand, Minus, Plus, ScanLine } from "lucide-react";
import type { Building, NpcSummary, PlacementCandidate, WorldView } from "@universe/shared";

const WIDTH = 1000;
const HEIGHT = 620;
const TILE_X = 10;
const TILE_Y = 5;
const colors: Record<string, string[]> = {
  "~": ["#102d48", "#102e4b", "#11324e"],
  w: ["#15516a", "#195b72", "#175770"],
  b: ["#c9a773", "#d9b484", "#bfa175"],
  g: ["#608a4f", "#699452", "#719d54"],
  f: ["#3b7047", "#437b4a", "#507d48"],
  h: ["#7d8b63", "#748260", "#8d976f"],
  m: ["#919ba7", "#7d8d9e", "#a0a9ae"],
};

type Point = { x: number; y: number };
type Selection = { kind: "npc" | "building"; id: string };
type Hit = Point & { selection: Selection };
type Motion = { from: Point; to: Point; start: number; duration: number };

function project(x: number, y: number): Point {
  return { x: WIDTH / 2 + (x - y) * TILE_X, y: 70 + (x + y) * TILE_Y };
}

function noise(x: number, y: number) {
  return ((Math.imul(x + 13, 374761393) ^ Math.imul(y + 19, 668265263)) >>> 0) % 997 / 997;
}

function shape(ctx: CanvasRenderingContext2D, color: string, ...points: number[]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

function tile(ctx: CanvasRenderingContext2D, x: number, y: number, fill: string) {
  shape(ctx, fill, x, y - TILE_Y, x + TILE_X + 0.4, y, x, y + TILE_Y + 0.4, x - TILE_X - 0.4, y);
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.fillStyle = "#182f32";
  ctx.fillRect(x - 1, y - size * 0.6, 3, size * 0.68);
  for (let i = 0; i < 3; i += 1) {
    const bottom = y - i * size * 0.32;
    const spread = size * (0.65 - i * 0.13);
    shape(ctx, "#214d3d", x, bottom - size, x + spread, bottom, x, bottom + 2, x - spread, bottom);
    shape(ctx, i === 2 ? "#65a367" : "#438454", x, bottom - size, x, bottom + 2, x - spread, bottom);
  }
}

function terrain(map: WorldView["map"]) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const code = map.tiles[y * map.width + x] ?? "~";
      const palette = colors[code] ?? colors.g!;
      const r = noise(x, y);
      const p = project(x, y);
      tile(ctx, p.x, p.y, palette[Math.floor(r * palette.length)]!);
      if (code === "w" || code === "~") {
        ctx.fillStyle = code === "w" ? "#68b3b13d" : "#37729945";
        if (r > 0.55) ctx.fillRect(p.x - 3, p.y, 3 + Math.floor(r * 4), 1);
      } else {
        ctx.fillStyle = r > 0.5 ? "#e1db9c65" : "#192f3055";
        ctx.fillRect(p.x - 4 + Math.floor(7 * r), p.y - 2, 2, 1);
      }
    }
  }
  return canvas;
}

function buildingSprite(ctx: CanvasRenderingContext2D, building: Building, { x, y }: Point) {
  if (building.status === "construction") {
    tile(ctx, x, y, "#ba9763");
    ctx.fillStyle = "#f4cc87";
    for (const [dx, dy] of [[-7, 0], [0, -4], [7, 0], [0, 4]] as const) {
      ctx.fillRect(x + dx, y + dy - 7, 2, 7);
    }
    return;
  }
  if (building.type === "farm") {
    tile(ctx, x, y, "#966338");
    for (let row = -3; row <= 3; row += 3) {
      for (let column = -1; column <= 1; column += 1) {
        ctx.fillStyle = column % 2 ? "#b6c66a" : "#ebcb65";
        ctx.fillRect(x + row + column * 3, y + row / 2 - column - 2, 2, 3);
      }
    }
    return;
  }
  if (building.type === "quarry") {
    shape(ctx, "#647788", x - 10, y, x - 4, y - 10, x + 5, y - 9, x + 10, y, x, y + 4);
    shape(ctx, "#c2ccd1", x - 10, y, x - 4, y - 10, x + 5, y - 9, x, y + 2);
    return;
  }
  shape(ctx, "#bfaf85", x - 8, y - 11, x, y - 7, x, y + 5, x - 8, y + 1);
  shape(ctx, "#8b795e", x, y - 7, x + 8, y - 11, x + 8, y + 1, x, y + 5);
  const library = building.type === "library";
  const camp = building.type === "lumberCamp";
  shape(ctx, library ? "#86b6be" : camp ? "#e1b06b" : "#df946c",
    x - 10, y - 10, x - 4, y - 21, x + 5, y - 16, x, y - 5);
  shape(ctx, library ? "#4c7d91" : camp ? "#a77a4b" : "#a65345",
    x - 4, y - 21, x + 5, y - 16, x + 10, y - 11, x, y - 5);
  ctx.fillStyle = "#26374a";
  ctx.fillRect(x - 5, y - 5, 3, 5);
  ctx.fillStyle = "#ffe09b";
  ctx.fillRect(x + 3, y - 4, 3, 3);
}

function sample(motion: Motion, now: number): Point {
  const fraction = Math.min(1, (now - motion.start) / motion.duration);
  return {
    x: motion.from.x + (motion.to.x - motion.from.x) * fraction,
    y: motion.from.y + (motion.to.y - motion.from.y) * fraction,
  };
}

const outfits = ["#62d4d7", "#dfb65e", "#ef9c9b", "#a69deb", "#b1d979"];

export function WorldCanvas({ world, reduced, selected, candidates, onSelect, onTile }: {
  world: WorldView;
  reduced: boolean;
  selected: Selection | null;
  candidates: PlacementCandidate[];
  onSelect: (selection: Selection) => void;
  onTile: (point: Point) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const data = useRef({ world, reduced, selected, candidates });
  const hits = useRef<Hit[]>([]);
  const motions = useRef(new Map<string, Motion>());
  const lastTick = useRef(0);
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    data.current = { world, reduced, selected, candidates };
  }, [world, reduced, selected, candidates]);

  useEffect(() => {
    const now = performance.now();
    const duration = Math.min(1100, Math.max(100, now - lastTick.current));
    lastTick.current = now;
    for (const npc of world.npcs) {
      const previous = motions.current.get(npc.id);
      if (previous?.to.x === npc.position.x && previous.to.y === npc.position.y) continue;
      motions.current.set(npc.id, {
        from: previous ? sample(previous, now) : npc.position,
        to: npc.position,
        start: now,
        duration,
      });
    }
  }, [world.npcs]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const ground = terrain(world.map);
    const decorations: { p: Point; draw: () => void }[] = [];
    for (let y = 0; y < world.map.height; y += 1) {
      for (let x = 0; x < world.map.width; x += 1) {
        const code = world.map.tiles[y * world.map.width + x];
        const r = noise(x, y);
        const p = project(x, y);
        if (code === "f" || (code === "g" && r > 0.93)) {
          decorations.push({ p, draw: () => tree(ctx, p.x, p.y, 4 + r * 9) });
        } else if (code === "m") {
          decorations.push({ p, draw: () => {
            shape(ctx, "#506575", p.x - 10, p.y, p.x, p.y - 14 - r * 9, p.x + 10, p.y, p.x, p.y + 4);
            shape(ctx, "#a9bbc1", p.x - 10, p.y, p.x, p.y - 14 - r * 9, p.x, p.y + 4);
          } });
        }
      }
    }
    let frame = 0;
    let lastDraw = -100;
    function draw(now: number) {
      if (!ctx) return;
      frame = requestAnimationFrame(draw);
      if (now - lastDraw < 30) return;
      lastDraw = now;
      const { world, reduced, selected, candidates } = data.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#102d48";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.translate(WIDTH / 2 + camera.x, HEIGHT / 2 + camera.y);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-WIDTH / 2, -HEIGHT / 2);
      ctx.drawImage(ground, 0, 0);
      for (let i = 0; i < 155; i += 1) {
        const x = Math.floor(noise(i, 3) * world.map.width);
        const y = Math.floor(noise(i, 7) * world.map.height);
        const code = world.map.tiles[y * world.map.width + x];
        if (code !== "w" && code !== "~") continue;
        const p = project(x, y);
        const wave = reduced ? 0.45 : (1 + Math.sin(now / 660 + i)) / 2;
        ctx.fillStyle = `rgba(133,210,220,${wave * 0.29})`;
        ctx.fillRect(p.x - 4 + Math.floor(wave * 4), p.y + i % 3, 4 + i % 5, 1);
      }
      const occupied = new Set(world.buildings.map((item) => project(item.x, item.y).y * WIDTH + project(item.x, item.y).x));
      const sprites = decorations.filter(({ p }) => !occupied.has(p.y * WIDTH + p.x));
      for (const spot of candidates) {
        const p = project(spot.x, spot.y);
        tile(ctx, p.x, p.y, "#53eac58c");
      }
      const nextHits: Hit[] = [];
      function mark(p: Point, selection: Selection) {
        nextHits.push({ ...p, selection });
        if (selected?.id === selection.id && selected.kind === selection.kind) {
          ctx!.strokeStyle = "#a9fff4";
          ctx!.lineWidth = 1.4;
          ctx!.strokeRect(p.x - 12, p.y - 16, 24, 21);
        }
      }
      for (const item of world.buildings) {
        const p = project(item.x, item.y);
        sprites.push({ p, draw: () => {
          buildingSprite(ctx, item, p);
          mark({ x: p.x, y: p.y - 7 }, { kind: "building", id: item.id });
        } });
      }
      for (const [index, npc] of world.npcs.entries()) {
        const motion = motions.current.get(npc.id);
        const position = reduced || !motion ? npc.position : sample(motion, now);
        const p = project(position.x, position.y);
        p.x = Math.round(p.x + (index % 5 - 2) * 2);
        p.y = Math.round(p.y + (index % 3 - 1) * 3);
        sprites.push({ p, draw: () => {
          const step = reduced || !motion || now >= motion.start + motion.duration ? 0 : Math.floor(now / 110) % 2;
          drawNpc(ctx, p, npc, index, step);
          mark({ x: p.x, y: p.y - 3 }, { kind: "npc", id: npc.id });
        } });
      }
      sprites.sort((a, b) => a.p.y - b.p.y).forEach(({ draw }) => draw());
      hits.current = nextHits;
      if (["cloudy", "rain", "storm"].includes(world.weather.current)) {
        for (let i = 0; i < 4; i += 1) {
          const x = (noise(i, 22) * WIDTH + (reduced ? 0 : now * 0.008)) % WIDTH;
          const y = 110 + noise(i, 13) * 375;
          const shade = ctx.createRadialGradient(x, y, 0, x, y, 95);
          shade.addColorStop(0, "#10264232");
          shade.addColorStop(1, "#10264200");
          ctx.fillStyle = shade;
          ctx.fillRect(x - 95, y - 95, 190, 190);
        }
      }
      ctx.resetTransform();
      ctx.fillStyle = `rgba(13,20,62,${(1 - world.time.daylight) * 0.59})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      if (["rain", "storm", "snow"].includes(world.weather.current)) {
        ctx.fillStyle = world.weather.current === "snow" ? "#e1f4ff99" : "#a2dcf657";
        for (let i = 0; i < 100; i += 1) {
          const x = noise(i, 15) * WIDTH;
          const y = (noise(i, 17) * HEIGHT + (reduced ? 0 : now * 0.19)) % HEIGHT;
          ctx.fillRect(x, y, 1, world.weather.current === "snow" ? 2 : 8);
        }
      }
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [world.map, camera]);

  function zoom(delta: number) {
    setCamera((c) => ({ ...c, zoom: Math.min(4, Math.max(0.7, c.zoom * delta)) }));
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const moved = drag.current?.moved;
    drag.current = null;
    if (moved) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const point = {
      x: (WIDTH * (event.clientX - bounds.left) / bounds.width - WIDTH / 2 - camera.x) / camera.zoom + WIDTH / 2,
      y: (HEIGHT * (event.clientY - bounds.top) / bounds.height - HEIGHT / 2 - camera.y) / camera.zoom + HEIGHT / 2,
    };
    if (candidates.length) {
      const x = Math.round(((point.y - 70) / TILE_Y + (point.x - WIDTH / 2) / TILE_X) / 2);
      const y = Math.round(((point.y - 70) / TILE_Y - (point.x - WIDTH / 2) / TILE_X) / 2);
      if (candidates.some((candidate) => candidate.x === x && candidate.y === y)) onTile({ x, y });
      return;
    }
    const hit = [...hits.current].reverse().find((item) => Math.abs(item.x - point.x) < 8 && Math.abs(item.y - point.y) < 9);
    if (hit) onSelect(hit.selection);
  }

  return <div className="map-frame" ref={shell}>
    <canvas ref={canvas} width={WIDTH} height={HEIGHT}
      aria-label={`Insel ${world.name} mit ${world.npcs.length} Bewohnern. Alle Bewohner und Gebäude sind auch über die Listen auswählbar.`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, moved: false };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (!start.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        drag.current = { x: event.clientX, y: event.clientY, moved: true };
        setCamera((c) => ({ ...c, x: c.x + dx * WIDTH / bounds.width, y: c.y + dy * HEIGHT / bounds.height }));
      }}
      onPointerCancel={() => { drag.current = null; }}
      onPointerUp={pointerUp} />
    <div className="map-tools">
      <button aria-label="Karte vergrößern" onClick={() => zoom(1.25)}><Plus size={17} /></button>
      <button aria-label="Karte verkleinern" onClick={() => zoom(0.8)}><Minus size={17} /></button>
      <input className="map-zoom" type="range" min={0.7} max={4} step={0.01} aria-label="Kartenzoom"
        value={camera.zoom} onChange={(event) => {
          const zoom = event.currentTarget.valueAsNumber;
          setCamera((c) => ({ ...c, zoom }));
        }} />
      <button aria-label="Karte zentrieren" onClick={() => setCamera({ x: 0, y: 0, zoom: 1 })}><ScanLine size={17} /></button>
      {document.fullscreenEnabled && <button aria-label="Vollbild umschalten" onClick={() => {
        setMapError("");
        const request = document.fullscreenElement ? document.exitFullscreen() : shell.current?.requestFullscreen();
        void request?.catch(() => setMapError("Vollbild ist gerade nicht verfügbar."));
      }}><Expand size={16} /></button>}
    </div>
    {mapError && <p className="map-error" role="status">{mapError}</p>}
  </div>;
}

function drawNpc(ctx: CanvasRenderingContext2D, { x, y }: Point, npc: NpcSummary, index: number, step: number) {
  ctx.fillStyle = "#172b3370";
  ctx.fillRect(x - 3, y + 1, 7, 2);
  ctx.fillStyle = "#283848";
  ctx.fillRect(x - 2, y - 1 - step, 2, 3);
  ctx.fillRect(x + 1, y - 2 + step, 2, 3);
  ctx.fillStyle = outfits[index % outfits.length]!;
  ctx.fillRect(x - 3, y - 5, 6, 4);
  ctx.fillStyle = index % 3 === 0 ? "#ad785e" : "#f1be92";
  ctx.fillRect(x - 2, y - 9, 4, 4);
  ctx.fillStyle = npc.action.type === "sleep" ? "#e2d6ff" : "#4d3e4a";
  ctx.fillRect(x - 2, y - 10, 4, 2);
}
