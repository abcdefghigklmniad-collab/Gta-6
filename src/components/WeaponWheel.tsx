import { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Flame,
  Hand,
  Rocket,
  ScanEye,
  Target,
  Zap,
} from 'lucide-react';
import { WEAPON_ORDER, WEAPONS, WeaponId } from '../game/types';

interface WeaponWheelProps {
  open: boolean;
  activeWeapon: WeaponId;
  weaponStats: Record<WeaponId, { mag: number; reserve: number }>;
  hasController: boolean;
  controllerRightStick: { x: number; y: number };
  onSelect: (id: WeaponId) => void;
  onClose: () => void;
}

const WHEEL_SIZE = 320;
const CENTER = WHEEL_SIZE / 2;
const OUTER_R = 148;
const INNER_R = 62;
const SLICE_COUNT = WEAPON_ORDER.length;
const SLICE_ANGLE = (Math.PI * 2) / SLICE_COUNT;
const START_OFFSET = -Math.PI / 2 - SLICE_ANGLE / 2;

function WeaponGlyph({ id, className }: { id: WeaponId; className?: string }) {
  switch (id) {
    case 'unarmed':
      return <Hand className={className} />;
    case 'pistol':
      return <Crosshair className={className} />;
    case 'smg':
      return <Zap className={className} />;
    case 'shotgun':
      return <Flame className={className} />;
    case 'rifle':
      return <Target className={className} />;
    case 'sniper':
      return <ScanEye className={className} />;
    case 'rpg':
      return <Rocket className={className} />;
  }
}

function wedgePath(index: number): string {
  const a0 = START_OFFSET + index * SLICE_ANGLE + 0.022;
  const a1 = START_OFFSET + (index + 1) * SLICE_ANGLE - 0.022;
  const x0o = CENTER + Math.cos(a0) * OUTER_R;
  const y0o = CENTER + Math.sin(a0) * OUTER_R;
  const x1o = CENTER + Math.cos(a1) * OUTER_R;
  const y1o = CENTER + Math.sin(a1) * OUTER_R;
  const x1i = CENTER + Math.cos(a1) * INNER_R;
  const y1i = CENTER + Math.sin(a1) * INNER_R;
  const x0i = CENTER + Math.cos(a0) * INNER_R;
  const y0i = CENTER + Math.sin(a0) * INNER_R;
  return [
    `M ${x0o.toFixed(2)} ${y0o.toFixed(2)}`,
    `A ${OUTER_R} ${OUTER_R} 0 0 1 ${x1o.toFixed(2)} ${y1o.toFixed(2)}`,
    `L ${x1i.toFixed(2)} ${y1i.toFixed(2)}`,
    `A ${INNER_R} ${INNER_R} 0 0 0 ${x0i.toFixed(2)} ${y0i.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function sliceIndexFromVector(dx: number, dy: number): number {
  let angle = Math.atan2(dy, dx) - START_OFFSET;
  while (angle < 0) angle += Math.PI * 2;
  while (angle >= Math.PI * 2) angle -= Math.PI * 2;
  return Math.floor(angle / SLICE_ANGLE) % SLICE_COUNT;
}

export function WeaponWheel({
  open,
  activeWeapon,
  weaponStats,
  hasController,
  controllerRightStick,
  onSelect,
  onClose,
}: WeaponWheelProps) {
  const [hoveredId, setHoveredId] = useState<WeaponId>(activeWeapon);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef(false);
  const latestHoveredRef = useRef<WeaponId>(activeWeapon);

  useEffect(() => {
    latestHoveredRef.current = hoveredId;
  }, [hoveredId]);

  // Reset highlight when opening; commit selection when released by L1/controller close
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setHoveredId(activeWeapon);
      latestHoveredRef.current = activeWeapon;
    } else if (!open && prevOpenRef.current) {
      // No-op here: explicit pointer/click confirms or controller closes cleanly via ref check below
    }
    prevOpenRef.current = open;
  }, [open, activeWeapon]);

  // DualShock 4 right-stick live selection
  useEffect(() => {
    if (!open || !hasController) return;
    const { x, y } = controllerRightStick;
    if (Math.hypot(x, y) > 0.35) {
      const idx = sliceIndexFromVector(x, y);
      const id = WEAPON_ORDER[idx];
      if (id && id !== latestHoveredRef.current) {
        setHoveredId(id);
        onSelect(id);
      }
    }
  }, [open, hasController, controllerRightStick, onSelect]);

  if (!open) return null;

  const focused = WEAPONS[hoveredId];
  const focusedStats = weaponStats[hoveredId] ?? { mag: 0, reserve: 0 };

  const resolveFromPointer = (clientX: number, clientY: number): WeaponId | null => {
    const el = wheelRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist < rect.width * 0.16) return null;
    return WEAPON_ORDER[sliceIndexFromVector(dx, dy)] ?? null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const id = resolveFromPointer(e.clientX, e.clientY);
    if (id && id !== hoveredId) {
      setHoveredId(id);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const id = resolveFromPointer(e.clientX, e.clientY);
    if (id) {
      onSelect(id);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#06090e]/68 select-none touch-none"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={wheelRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative w-[300px] h-[300px] sm:w-[320px] sm:h-[320px] transition-transform duration-150"
      >
        <svg viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`} className="w-full h-full drop-shadow-2xl">
          {WEAPON_ORDER.map((wid, idx) => {
            const w = WEAPONS[wid];
            const isSelected = wid === hoveredId;
            const isEquipped = wid === activeWeapon;
            return (
              <path
                key={wid}
                d={wedgePath(idx)}
                fill={isSelected ? 'rgba(245, 158, 11, 0.28)' : 'rgba(13, 19, 29, 0.92)'}
                stroke={isSelected ? w.accent : isEquipped ? 'rgba(253, 230, 138, 0.7)' : 'rgba(255, 255, 255, 0.14)'}
                strokeWidth={isSelected ? 2.6 : 1.25}
                className="cursor-pointer transition-colors duration-75"
              />
            );
          })}
        </svg>

        {/* Polar Icons & Labels */}
        {WEAPON_ORDER.map((wid, idx) => {
          const w = WEAPONS[wid];
          const midAngle = START_OFFSET + (idx + 0.5) * SLICE_ANGLE;
          const labelR = (INNER_R + OUTER_R) * 0.51;
          const leftPct = ((CENTER + Math.cos(midAngle) * labelR) / WHEEL_SIZE) * 100;
          const topPct = ((CENTER + Math.sin(midAngle) * labelR) / WHEEL_SIZE) * 100;
          const st = weaponStats[wid] ?? { mag: 0, reserve: 0 };
          const isSelected = wid === hoveredId;
          return (
            <button
              key={wid}
              type="button"
              onMouseEnter={() => setHoveredId(wid)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(wid);
                onClose();
              }}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 pointer-events-auto focus:outline-none"
            >
              <WeaponGlyph
                id={wid}
                className={`w-5 h-5 transition-transform duration-75 ${isSelected ? 'scale-110' : ''}`}
              />
              <span
                className="text-[10px] font-bold tracking-wider uppercase"
                style={{ color: isSelected ? '#fef3c7' : w.accent }}
              >
                {w.shortName}
              </span>
              {w.magSize > 0 && (
                <span className="font-mono-tabular text-[9px] text-[#cbd5e1]/90 leading-none">
                  {st.mag + st.reserve}
                </span>
              )}
            </button>
          );
        })}

        {/* Center Readout Hub */}
        <div
          onClick={onClose}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[116px] h-[116px] rounded-full bg-[#0a1019]/96 border border-white/15 flex flex-col items-center justify-center text-center px-2 cursor-pointer"
        >
          <span
            className="text-[10px] font-bold uppercase tracking-[0.14em]"
            style={{ color: focused.accent }}
          >
            {focused.shortName}
          </span>
          <span className="text-xs font-bold text-[#f6f3ee] leading-tight mt-0.5">
            {focused.name}
          </span>
          <span className="font-mono-tabular text-[11px] text-[#cbd5e1] mt-1">
            {focused.magSize > 0 ? `${focusedStats.mag} / ${focusedStats.reserve}` : 'MELEE'}
          </span>
          <span className="text-[9px] text-[#8fa1b5] mt-1 uppercase tracking-wider">
            {hasController ? 'R-Stick · L1' : 'Click · Tab'}
          </span>
        </div>
      </div>
    </div>
  );
}
