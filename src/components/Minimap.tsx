import { useEffect, useRef } from 'react';
import { MinimapBlip } from '../game/types';
import { BRIDGE_X_END, BRIDGE_X_START, BRIDGE_Z, ROAD_SEGMENTS } from '../game/worldData';

interface MinimapProps {
  playerPos: { x: number; z: number; yaw: number };
  blips: MinimapBlip[];
  onOpenMap: () => void;
}

export function Minimap({ playerPos, blips, onOpenMap }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const r = size / 2;
    const scale = 0.24; // world meters -> px

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.clip();

    // Ocean base
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, size, size);

    const toPx = (wx: number, wz: number): [number, number] => [
      r + (wx - playerPos.x) * scale,
      r + (wz - playerPos.z) * scale,
    ];

    // Mainland silhouette (expanded 1.5km coastal state)
    const [mlX, mlY] = toPx(-560, -520);
    const [mlX2, mlY2] = toPx(152, 445);
    ctx.fillStyle = '#2d3b32';
    ctx.fillRect(mlX, mlY, mlX2 - mlX, mlY2 - mlY);

    // Sandy beach band
    const [bX, bY] = toPx(118, -360);
    const [bX2, bY2] = toPx(154, 420);
    ctx.fillStyle = '#c8b083';
    ctx.fillRect(bX, bY, bX2 - bX, bY2 - bY);

    // Marina Island silhouette
    const [iX, iY] = toPx(355, 5);
    ctx.fillStyle = '#2d3b32';
    ctx.beginPath();
    ctx.ellipse(iX, iY, 88 * scale, 132 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Palm Key South island silhouette
    const [pkX, pkY] = toPx(395, 275);
    ctx.fillStyle = '#2d3b32';
    ctx.beginPath();
    ctx.ellipse(pkX, pkY, 102 * scale, 102 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Airport Runway
    const [rwX, rwY] = toPx(-128, -328);
    ctx.fillStyle = '#475569';
    ctx.fillRect(rwX, rwY, 255 * scale, 26 * scale);

    // Road segments
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (const seg of ROAD_SEGMENTS) {
      const [x1, y1] = toPx(seg.x1, seg.z1);
      const [x2, y2] = toPx(seg.x2, seg.z2);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();

    // Solis Bay Bridge
    const [br1, brz] = toPx(BRIDGE_X_START, BRIDGE_Z);
    const [br2] = toPx(BRIDGE_X_END, BRIDGE_Z);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(br1, brz);
    ctx.lineTo(br2, brz);
    ctx.stroke();

    // World Blips
    for (const b of blips) {
      const [bx, by] = toPx(b.x, b.z);
      const dx = bx - r;
      const dy = by - r;
      const d = Math.hypot(dx, dy);
      let px = bx;
      let py = by;
      if (d > r - 8 && b.kind === 'mission') {
        px = r + (dx / d) * (r - 8);
        py = r + (dy / d) * (r - 8);
      } else if (d > r - 4) {
        continue;
      }

      ctx.fillStyle = b.color;
      if (b.kind === 'mission') {
        ctx.beginPath();
        ctx.arc(px, py, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0b1117';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (b.kind === 'police') {
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, b.kind === 'event' ? 3.8 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player heading chevron at center
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(-playerPos.yaw + Math.PI);
    ctx.fillStyle = '#f6f3ee';
    ctx.strokeStyle = '#0b1117';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Clean static outer bezel
    ctx.strokeStyle = 'rgba(255,245,232,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r, r, r - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [playerPos, blips]);

  return (
    <button
      type="button"
      onClick={onOpenMap}
      aria-label="Open world map"
      className="pointer-events-auto relative rounded-full overflow-hidden shadow-lg active:scale-95 transition-transform"
      style={{ width: 120, height: 120, background: 'rgba(11,17,24,0.85)' }}
    >
      <canvas ref={canvasRef} width={128} height={128} className="w-full h-full block" />
      <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-bold tracking-widest text-[#f6f3ee]/85 pointer-events-none">
        N
      </span>
    </button>
  );
}
