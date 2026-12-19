import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flame,
  Lightbulb,
  RotateCw,
  Volume2,
} from 'lucide-react';
import { VehicleKind } from '../game/types';
import { MobileInputState } from '../game/engine';

interface MobileControlsProps {
  inVehicle: boolean;
  vehicleKind: VehicleKind | null;
  interactPrompt: string | null;
  isAiming: boolean;
  onInput: (partial: Partial<MobileInputState>) => void;
  onInteract: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onHorn: () => void;
  onLights: () => void;
  onFire: () => void;
  onOpenWeaponWheel: () => void;
  onReload: () => void;
  onToggleAim: () => void;
}

export function MobileControls({
  inVehicle,
  vehicleKind,
  interactPrompt,
  isAiming,
  onInput,
  onInteract,
  onJump,
  onCrouch,
  onHorn,
  onLights,
  onFire,
  onOpenWeaponWheel,
  onReload,
  onToggleAim,
}: MobileControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPid = useRef<number | null>(null);
  const isHeli = vehicleKind === 'helicopter';

  const handleStickStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    stickPid.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e);
  };

  const updateStick = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onInput({
      moveX: dx / maxR,
      moveY: -dy / maxR,
    });
  };

  const handleStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPid.current) return;
    stickPid.current = null;
    setKnob({ x: 0, y: 0 });
    onInput({ moveX: 0, moveY: 0 });
  };

  const holdBtn = (patchOn: Partial<MobileInputState>, patchOff: Partial<MobileInputState>) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      onInput(patchOn);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.stopPropagation();
      onInput(patchOff);
    },
    onPointerCancel: () => onInput(patchOff),
    onPointerLeave: () => onInput(patchOff),
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-4 pb-[max(16px,env(safe-area-inset-bottom))] px-[max(16px,env(safe-area-inset-left))]">
      {/* Left control cluster: Steering buttons for driving OR Virtual Thumbstick for on-foot/heli */}
      {inVehicle && !isHeli ? (
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            aria-label="Steer left"
            {...holdBtn({ steerLeft: true }, { steerLeft: false })}
            className="w-14 h-14 rounded-2xl hud-panel flex items-center justify-center text-[#f6f3ee] active:bg-[#f59e0b]/40"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>
          <button
            type="button"
            aria-label="Steer right"
            {...holdBtn({ steerRight: true }, { steerRight: false })}
            className="w-14 h-14 rounded-2xl hud-panel flex items-center justify-center text-[#f6f3ee] active:bg-[#f59e0b]/40"
          >
            <ChevronRight className="w-7 h-7" />
          </button>
        </div>
      ) : (
        <div
          ref={stickRef}
          onPointerDown={handleStickStart}
          onPointerMove={(e) => {
            if (e.pointerId === stickPid.current) updateStick(e);
          }}
          onPointerUp={handleStickEnd}
          onPointerCancel={handleStickEnd}
          className="pointer-events-auto relative w-28 h-28 rounded-full hud-panel flex items-center justify-center touch-none"
        >
          <div className="w-10 h-10 rounded-full border border-white/15" />
          <div
            className="absolute w-12 h-12 rounded-full bg-[#f59e0b]/85 border border-[#fef3c7]/60 shadow-md"
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
          />
        </div>
      )}

      {/* Right control cluster: Contextual actions */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5">
        <div className="flex items-center gap-2">
          {inVehicle && !isHeli && (
            <>
              <button
                type="button"
                aria-label="Horn"
                onClick={(e) => {
                  e.stopPropagation();
                  onHorn();
                }}
                className="w-11 h-11 rounded-full hud-panel flex items-center justify-center text-[#f6f3ee] active:bg-[#f59e0b]/40"
              >
                <Volume2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Headlights"
                onClick={(e) => {
                  e.stopPropagation();
                  onLights();
                }}
                className="w-11 h-11 rounded-full hud-panel flex items-center justify-center text-[#f6f3ee] active:bg-[#f59e0b]/40"
              >
                <Lightbulb className="w-5 h-5" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label={inVehicle ? 'Exit vehicle' : 'Interact'}
            onClick={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className={`h-11 px-3.5 rounded-full hud-panel flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#f6f3ee] active:bg-[#f59e0b]/50 ${
              interactPrompt || inVehicle ? 'border-[#f59e0b]/70 text-[#fde68a]' : ''
            }`}
          >
            <CarFront className="w-4 h-4" />
            <span>{inVehicle ? 'Exit' : interactPrompt ? 'Action' : 'Use'}</span>
          </button>
        </div>

        {inVehicle && !isHeli ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Brake"
              {...holdBtn({ brake: true }, { brake: false })}
              className="w-14 h-16 rounded-2xl hud-panel flex flex-col items-center justify-center text-[#fca5a5] active:bg-[#ef4444]/40 text-[10px] font-bold"
            >
              <ArrowDown className="w-5 h-5" />
              BRK
            </button>
            <button
              type="button"
              aria-label="Accelerate"
              {...holdBtn({ gas: true }, { gas: false })}
              className="w-16 h-20 rounded-2xl bg-[#f59e0b]/85 border border-[#fef3c7]/50 flex flex-col items-center justify-center text-[#0b1117] active:bg-[#fbbf24] text-[11px] font-bold"
            >
              <ArrowUp className="w-6 h-6" />
              GAS
            </button>
          </div>
        ) : isHeli ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Descend"
              {...holdBtn({ crouch: true }, { crouch: false })}
              className="w-14 h-14 rounded-2xl hud-panel flex flex-col items-center justify-center text-[#f6f3ee] active:bg-[#14b8a6]/40 text-[10px] font-bold"
            >
              <ArrowDown className="w-5 h-5" />
              DOWN
            </button>
            <button
              type="button"
              aria-label="Climb"
              {...holdBtn({ jump: true }, { jump: false })}
              className="w-14 h-14 rounded-2xl bg-[#f59e0b]/85 border border-[#fef3c7]/50 flex flex-col items-center justify-center text-[#0b1117] active:bg-[#fbbf24] text-[10px] font-bold"
            >
              <ArrowUp className="w-5 h-5" />
              UP
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-end gap-2">
            {/* Weapon controls row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Open weapon wheel"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWeaponWheel();
                }}
                className="h-10 px-3 rounded-full hud-panel flex items-center text-[10px] font-bold text-[#fde68a] active:bg-[#f59e0b]/40"
              >
                WPN
              </button>
              <button
                type="button"
                aria-label="Reload weapon"
                onClick={(e) => {
                  e.stopPropagation();
                  onReload();
                }}
                className="w-10 h-10 rounded-full hud-panel flex items-center justify-center text-[#f6f3ee] active:bg-white/20"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Aim"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleAim();
                }}
                className={`w-10 h-10 rounded-full hud-panel flex items-center justify-center ${
                  isAiming ? 'border-[#fde68a] text-[#fde68a]' : 'text-[#f6f3ee]'
                }`}
              >
                <Crosshair className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Fire weapon"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInput({ fire: true });
                  onFire();
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onInput({ fire: false });
                }}
                onPointerCancel={() => onInput({ fire: false })}
                onPointerLeave={() => onInput({ fire: false })}
                className="w-14 h-14 rounded-full bg-[#ef4444]/90 border border-[#fecaca]/70 flex items-center justify-center text-white active:bg-[#f87171] shadow-lg"
              >
                <Flame className="w-6 h-6" />
              </button>
            </div>
            {/* Movement actions row */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Crouch"
                onClick={(e) => {
                  e.stopPropagation();
                  onCrouch();
                }}
                className="w-12 h-12 rounded-full hud-panel flex items-center justify-center text-[10px] font-bold text-[#f6f3ee] active:bg-white/20"
              >
                LOW
              </button>
              <button
                type="button"
                aria-label="Sprint"
                {...holdBtn({ sprint: true }, { sprint: false })}
                className="w-13 h-13 rounded-full hud-panel flex items-center justify-center text-[10px] font-bold text-[#fde68a] active:bg-[#f59e0b]/40"
              >
                RUN
              </button>
              <button
                type="button"
                aria-label="Jump"
                onClick={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                className="w-14 h-14 rounded-full bg-[#f59e0b]/85 border border-[#fef3c7]/50 flex items-center justify-center text-[11px] font-bold text-[#0b1117] active:bg-[#fbbf24]"
              >
                JMP
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
