import { useEffect, useRef } from "react";
import type { MetaResponse, PlayerView } from "@universe/shared";

const width = 300;
const height = 220;
const radius = 73;

function point(i: number, total: number, scale: number) {
  const angle = 2 * Math.PI * i / total - Math.PI / 2;
  return { x: width / 2 + Math.cos(angle) * radius * scale, y: height / 2 + Math.sin(angle) * radius * scale };
}

export function Radar({ player, meta }: { player: PlayerView; meta: MetaResponse }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const ctx = context;
    const entries = meta.attributes;
    const max = Math.max(5, ...entries.map(({ id }) => player.attributes[id].level));
    function polygon(scale: (index: number) => number) {
      ctx.beginPath();
      entries.forEach((_, index) => {
        const { x, y } = point(index, entries.length, scale(index));
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    }
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#344762";
    for (let ring = 1; ring <= 5; ring += 1) {
      polygon(() => ring / 5);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "11px system-ui";
    entries.forEach(({ label }, index) => {
      const end = point(index, entries.length, 1);
      const text = point(index, entries.length, 1.33);
      ctx.beginPath();
      ctx.moveTo(width / 2, height / 2);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      ctx.fillStyle = "#c8d8ef";
      ctx.fillText(label, text.x, text.y, 100);
    });
    polygon((index) => player.attributes[entries[index]!.id].level / max);
    ctx.fillStyle = "#23d7ff58";
    ctx.fill();
    ctx.strokeStyle = "#6ae9ff";
    ctx.stroke();
  }, [player, meta]);
  return <canvas className="radar" ref={canvas} width={width * 2} height={height * 2} role="img"
    aria-label={`Attribut-Radar. ${meta.attributes.map(({ id, label }) => `${label}: Level ${player.attributes[id].level}`).join(", ")}`} />;
}
