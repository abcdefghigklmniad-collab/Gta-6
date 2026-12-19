import { useEffect, useState } from 'react';
import {
  CloudFog,
  CloudLightning,
  CloudRain,
  Eye,
  MapPin,
  Pause,
  Radio,
  Star,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HudSnapshot, PROTAGONISTS, RADIO_STATIONS, WEAPON_ORDER, WeaponId, WEAPONS } from '../game/types';
import { FAST_TELEPORT_LOCATIONS } from '../game/worldData';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  showTouch: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onCycleRadio: () => void;
  onSwitchChar: () => void;
  onSkipCutscene: () => void;
  onInteract: () => void;
  onRespawn: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onToggleCamera: () => void;
  onFastTravel: (x: number, z: number, label: string) => void;
}

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function HudOverlay({
  hud,
  showTouch,
  onPause,
  onToggleMute,
  onCycleRadio,
  onSwitchChar,
  onSkipCutscene,
  onInteract,
  onRespawn,
  onSelectWeapon,
  onToggleCamera,
  onFastTravel,
}: HudOverlayProps) {
  const [tpOpen, setTpOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && hud.mode === 'playing') {
        setTpOpen((prev) => !prev);
      } else if (e.code === 'Escape') {
        setTpOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.mode]);

  const activeWeapon = WEAPONS[hud.weaponId];
  const radioInfo = RADIO_STATIONS.find((s) => s.id === hud.radioStation) ?? RADIO_STATIONS[0];
  const WeatherIcon =
    hud.weather === 'storm'
      ? CloudLightning
      : hud.weather === 'rain'
        ? CloudRain
        : hud.weather === 'fog'
          ? CloudFog
          : Sun;

  // Cinematic letterbox bars during cutscene
  if (hud.mode === 'cutscene') {
    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between">
        <div className="h-[11vh] bg-[#06090e] flex items-end justify-between px-6 pb-3 pointer-events-auto">
          <div className="text-xs tracking-[0.2em] uppercase text-[#fde68a]/85 font-semibold">
            {hud.activeMission?.title ?? 'Cutscene'}
          </div>
          <button
            type="button"
            onClick={onSkipCutscene}
            className="text-xs px-3 py-1 rounded border border-white/20 text-[#f6f3ee] hover:bg-white/10"
          >
            Skip
          </button>
        </div>
        <div className="min-h-[14vh] bg-[#06090e] flex flex-col items-center justify-center px-6 py-4 text-center">
          {hud.dialogue && (
            <>
              <div
                className="text-xs font-bold tracking-wider uppercase mb-1"
                style={{ color: hud.dialogue.speakerColor }}
              >
                {hud.dialogue.speaker}
              </div>
              <p className="text-sm sm:text-base text-[#f6f3ee] max-w-2xl leading-relaxed">
                {hud.dialogue.text}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  // Busted / Wasted modal
  if (hud.mode === 'busted' || hud.mode === 'wasted') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65">
        <div className="hud-panel rounded-xl p-8 text-center max-w-sm w-[90%]">
          <div className="font-display text-5xl font-extrabold tracking-widest uppercase text-[#ef4444]">
            {hud.mode === 'busted' ? 'Busted' : 'Wasted'}
          </div>
          <p className="mt-2 text-sm text-[#cbd5e1]">
            {hud.mode === 'busted'
              ? 'SC-PD boxed you in. Pay bail to return to Sunset Strip.'
              : 'You are back at Bayfront Clinic. Stay sharp out there.'}
          </p>
          <button
            type="button"
            onClick={onRespawn}
            className="mt-6 w-full py-3 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0b1117] font-display text-xl font-bold tracking-wider uppercase"
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-area-hud">
      {/* Center Crosshair & Hit Marker when armed on foot */}
      {!hud.inVehicle && hud.weaponId !== 'unarmed' && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex items-center justify-center">
          <div
            className={`relative rounded-full transition-all duration-75 ${
              hud.isAiming ? 'w-7 h-7 border border-[#fde68a]/90' : 'w-5 h-5 border border-white/55'
            }`}
          >
            <div className="w-1 h-1 rounded-full bg-[#fde68a] absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          {hud.hitMarkerTimer > 0 && (
            <div className="absolute w-6 h-6 rotate-45 border-2 border-[#ef4444]" />
          )}
        </div>
      )}

      {/* TOP PERIMETER BAR */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Circular Minimap + District + Health/Armor/Stamina */}
        <div className="flex items-start gap-2.5">
          <Minimap playerPos={hud.playerPos} blips={hud.blips} onOpenMap={onPause} />
          <div className="hidden sm:flex flex-col gap-1.5 pt-1">
            <div className="hud-panel px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#f6f3ee] tracking-wide whitespace-nowrap">
              {hud.district}
            </div>
            {/* Compact Health / Armor / Stamina bars */}
            <div className="w-28 flex flex-col gap-1 px-0.5">
              <div className="h-1.5 bg-black/60 rounded-full overflow-hidden">
                <div className="h-full bg-[#22c55e]" style={{ width: `${hud.health}%` }} />
              </div>
              <div className="h-1.5 bg-black/60 rounded-full overflow-hidden">
                <div className="h-full bg-[#38bdf8]" style={{ width: `${hud.armor}%` }} />
              </div>
              <div className="h-1 bg-black/60 rounded-full overflow-hidden">
                <div className="h-full bg-[#f59e0b]" style={{ width: `${hud.stamina}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Center Banner Notification */}
        {hud.banner && (
          <div className="hud-panel rounded-lg px-4 py-2 text-center shadow-lg max-w-xs sm:max-w-sm">
            <div
              className="font-display text-lg font-bold tracking-wider uppercase leading-tight"
              style={{ color: hud.banner.color }}
            >
              {hud.banner.title}
            </div>
            <div className="text-[11px] text-[#d1dbe6]">{hud.banner.subtitle}</div>
          </div>
        )}

        {/* Top-Right: Wanted Stars, Cash, Clock/Weather, Utility Buttons */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <div className="hud-panel rounded-md px-2.5 py-1 flex items-center gap-2 text-xs font-mono-tabular text-[#e6edf5]">
              <WeatherIcon className="w-3.5 h-3.5 text-[#fde68a]" />
              <span>{formatClock(hud.timeOfDay)}</span>
            </div>
            <button
              type="button"
              onClick={() => setTpOpen((v) => !v)}
              aria-label="Fast teleport"
              title="Fast Teleport (T)"
              className={`hud-panel w-8 h-8 rounded-md flex items-center justify-center hover:border-[#f59e0b] ${
                tpOpen ? 'text-[#0b1117] bg-[#f59e0b]' : 'text-[#fde68a]'
              }`}
            >
              <MapPin className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleCamera}
              aria-label="Toggle camera view"
              title={`Camera: ${hud.cameraMode === 'cockpit' ? 'Interior / First-Person' : 'Third-Person'} (V)`}
              className={`hud-panel w-8 h-8 rounded-md flex items-center justify-center hover:border-[#f59e0b] ${
                hud.cameraMode === 'cockpit' ? 'text-[#0b1117] bg-[#f59e0b]' : 'text-[#e6edf5]'
              }`}
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onSwitchChar}
              aria-label="Switch protagonist"
              title={`Switch protagonist (${PROTAGONISTS[hud.protagonist].name})`}
              className="hud-panel w-8 h-8 rounded-md flex items-center justify-center text-[#fde68a] hover:border-[#f59e0b]"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Toggle audio"
              className="hud-panel w-8 h-8 rounded-md flex items-center justify-center text-[#f6f3ee] hover:border-[#f59e0b]"
            >
              {hud.settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause menu"
              className="hud-panel w-8 h-8 rounded-md flex items-center justify-center text-[#f6f3ee] hover:border-[#f59e0b]"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {tpOpen && (
            <div className="pointer-events-auto hud-panel rounded-lg p-2 w-60 max-h-[60vh] overflow-y-auto shadow-2xl border border-[#f59e0b]/40">
              <div className="flex items-center justify-between px-1.5 pb-1.5 mb-1 border-b border-white/10">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#fde68a]">
                  Fast Teleport
                </span>
                <button
                  type="button"
                  onClick={() => setTpOpen(false)}
                  aria-label="Close teleport menu"
                  className="text-[#9fb0c2] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {FAST_TELEPORT_LOCATIONS.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => {
                      onFastTravel(spot.x, spot.z, spot.label);
                      setTpOpen(false);
                    }}
                    className="w-full text-left px-2 py-1.5 rounded bg-black/35 hover:bg-white/15 border border-white/5 hover:border-[#f59e0b]/50 transition-colors"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: spot.color }}
                      />
                      <span className="text-[11px] font-semibold text-[#f6f3ee] truncate">
                        {spot.label}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#9fb0c2] pl-3.5 truncate">
                      {spot.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="font-mono-tabular text-lg font-bold text-[#86efac] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            ${hud.cash.toLocaleString()}
          </div>

          {/* Wanted Level Stars */}
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-4 h-4 ${
                  n <= hud.wantedLevel
                    ? hud.isInSight
                      ? 'fill-[#ef4444] text-[#fecaca]'
                      : 'fill-[#f59e0b] text-[#fde68a]'
                    : 'text-white/25'
                }`}
              />
            ))}
          </div>
          {hud.wantedLevel > 0 && !hud.isInSight && (
            <div className="w-24 h-1 bg-black/60 rounded-full overflow-hidden">
              <div className="h-full bg-[#38bdf8]" style={{ width: `${hud.wantedCooldown * 100}%` }} />
            </div>
          )}

          {/* Active Mission Tracker */}
          {hud.activeMission && (
            <div className="hud-panel rounded-md px-3 py-1.5 text-right max-w-[210px] mt-0.5">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[#fde68a]">
                {hud.activeMission.title}
              </div>
              <div className="text-[11px] text-[#e6edf5] leading-snug">
                {hud.activeMission.objective}
              </div>
              <div className="mt-0.5 font-mono-tabular text-[10px] text-[#9fb0c2] flex items-center justify-end gap-2">
                <span>{hud.missionDistance}m</span>
                {hud.missionTimer !== null && (
                  <span className={hud.missionTimer < 15 ? 'text-[#f87171]' : ''}>
                    {hud.missionTimer}s
                  </span>
                )}
              </div>
            </div>
          )}

          {hud.saveToast && (
            <div className="text-[11px] text-[#86efac] font-medium drop-shadow">{hud.saveToast}</div>
          )}
        </div>
      </div>

      {/* BOTTOM PERIMETER READOUT (kept unobscured when touch controls are active) */}
      <div
        className={`flex items-end ${
          showTouch ? 'justify-center pb-1' : 'justify-between'
        }`}
      >
        {/* Interaction Prompt (desktop button) */}
        {!showTouch && hud.interactPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto hud-panel px-3.5 py-2 rounded-lg text-xs font-semibold text-[#fde68a] border-[#f59e0b]/60"
          >
            E · {hud.interactPrompt}
          </button>
        )}
        {!showTouch && !hud.interactPrompt && <div />}

        {/* Vehicle Telemetry / Radio OR Active Weapon Arsenal Cluster */}
        <div className="flex items-end gap-2.5">
          {hud.inVehicle ? (
            <>
              <button
                type="button"
                onClick={onCycleRadio}
                className="pointer-events-auto hud-panel rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] text-[#e6edf5] hover:border-[#f59e0b]"
              >
                <Radio className="w-3.5 h-3.5" style={{ color: radioInfo.accent }} />
                <span className="whitespace-nowrap">{radioInfo.name}</span>
              </button>
              <div className="hud-panel rounded-lg px-3 py-1.5 flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-bold leading-none text-[#f6f3ee]">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] font-semibold text-[#9fb0c2] uppercase">
                  km/h · {hud.vehicleKind === 'helicopter' ? `${hud.altitude}m` : hud.gear === -1 ? 'R' : `G${hud.gear}`}
                </span>
              </div>
            </>
          ) : (
            <div className={`flex flex-col items-end gap-1.5 ${showTouch ? 'mb-20' : ''}`}>
              {/* Quick 1–7 weapon slot switcher */}
              <div className="pointer-events-auto hidden sm:flex items-center gap-1">
                {WEAPON_ORDER.map((wid, idx) => {
                  const w = WEAPONS[wid];
                  const active = wid === hud.weaponId;
                  return (
                    <button
                      key={wid}
                      type="button"
                      onClick={() => onSelectWeapon(wid)}
                      title={`${idx + 1}: ${w.name}`}
                      className={`px-2 py-1 rounded text-[10px] font-bold tracking-wider border transition-colors ${
                        active
                          ? 'bg-[#f59e0b] text-[#0b1117] border-[#fef3c7]'
                          : 'hud-panel text-[#cbd5e1] border-white/10 hover:border-white/35'
                      }`}
                    >
                      {w.shortName}
                    </button>
                  );
                })}
              </div>
              <div className="hud-panel rounded-lg px-3 py-1.5 flex items-baseline gap-2.5">
                <span
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: activeWeapon.accent }}
                >
                  {activeWeapon.name}
                </span>
                {activeWeapon.magSize > 0 && (
                  <span className="font-mono-tabular text-sm font-bold text-[#f6f3ee]">
                    {hud.reloading ? 'RLD' : `${hud.ammo}/${hud.reserveAmmo}`}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
