import { useEffect, useRef, useState } from 'react';
import {
  CarFront,
  Check,
  CloudSun,
  Gamepad2,
  Home,
  Map as MapIcon,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {
  CharacterStyle,
  ControllerBindings,
  DEFAULT_CONTROLLER_BINDINGS,
  GameSettings,
  GraphicsPreset,
  HudSnapshot,
  ProtagonistId,
  PROTAGONISTS,
  RADIO_STATIONS,
  SaveSlotData,
  VEHICLE_SPECS,
  VehicleKind,
  VehicleStyle,
  WeatherType,
} from '../game/types';
import { MISSIONS } from '../game/missions';
import {
  BRIDGE_X_END,
  BRIDGE_X_START,
  BRIDGE_Z,
  DISTRICTS,
  FAST_TELEPORT_LOCATIONS,
  HOUSE_POS,
  INTERACTIVE_ZONES,
  MAYA_HOME_POS,
  ROAD_SEGMENTS,
} from '../game/worldData';

interface PauseMenuProps {
  hud: HudSnapshot;
  saves: SaveSlotData[];
  onResume: () => void;
  onStartMission: (id: string) => void;
  onResolveChoice: (optId: string) => void;
  onFastTravel: (x: number, z: number, label: string) => void;
  onSwitchProtagonist: (id: ProtagonistId) => void;
  onUpdateCharacterStyle: (partial: Partial<CharacterStyle>) => void;
  onUpdateVehicleStyle: (partial: Partial<VehicleStyle>) => void;
  onSpawnVehicle: (kind: VehicleKind) => void;
  onSaveGame: (slotId: string, label: string) => void;
  onLoadGame: (slotId: string) => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSetTimeWeather: (time?: number, weather?: WeatherType) => void;
}

type TabId = 'map' | 'missions' | 'style' | 'saves' | 'settings';

const PAINT_SWATCHES = ['#f97316', '#ef4444', '#0284c7', '#14b8a6', '#eab308', '#f8fafc', '#1e293b', '#c084fc'];
const WHEEL_SWATCHES = ['#d1d5db', '#fbbf24', '#1f2937', '#f97316'];
const HAIR_COLORS = ['#1f1612', '#4a3525', '#a16207', '#dc2626', '#e2e8f0'];

const BIND_ACTIONS: { key: keyof ControllerBindings; label: string }[] = [
  { key: 'jump', label: 'Jump' },
  { key: 'crouch', label: 'Crouch' },
  { key: 'interact', label: 'Interact / Use' },
  { key: 'enterExit', label: 'Enter / Exit Vehicle' },
  { key: 'weaponWheel', label: 'Weapon Wheel' },
  { key: 'sprint', label: 'Sprint' },
  { key: 'aim', label: 'Aim (ADS)' },
  { key: 'fire', label: 'Fire / Gas' },
  { key: 'reload', label: 'Reload' },
  { key: 'camera', label: 'Camera View' },
  { key: 'pause', label: 'Pause Menu' },
];

const DS4_BUTTON_LABELS: Record<number, string> = {
  0: 'Cross (×)',
  1: 'Circle (○)',
  2: 'Square (□)',
  3: 'Triangle (△)',
  4: 'L1',
  5: 'R1',
  6: 'L2',
  7: 'R2',
  8: 'Share',
  9: 'Options',
  10: 'L3',
  11: 'R3',
  12: 'D-Up',
  13: 'D-Down',
  14: 'D-Left',
  15: 'D-Right',
  16: 'PS',
  17: 'Touchpad',
};

function buttonLabel(idx: number): string {
  return DS4_BUTTON_LABELS[idx] ?? `Btn ${idx}`;
}

export function PauseMenu({
  hud,
  saves,
  onResume,
  onStartMission,
  onResolveChoice,
  onFastTravel,
  onSwitchProtagonist,
  onUpdateCharacterStyle,
  onUpdateVehicleStyle,
  onSpawnVehicle,
  onSaveGame,
  onLoadGame,
  onUpdateSettings,
  onSetTimeWeather,
}: PauseMenuProps) {
  const [tab, setTab] = useState<TabId>('map');
  const [rebinding, setRebinding] = useState<keyof ControllerBindings | null>(null);
  const mapRef = useRef<HTMLCanvasElement | null>(null);

  // Live Gamepad button capture when remapping an action
  useEffect(() => {
    if (!rebinding) return;
    let raf = 0;
    const poll = () => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = Array.from(pads).find((p) => Boolean(p));
      if (pad) {
        for (let i = 0; i < pad.buttons.length; i++) {
          if (pad.buttons[i]?.pressed) {
            onUpdateSettings({
              controllerBindings: {
                ...hud.settings.controllerBindings,
                [rebinding]: i,
              },
            });
            setRebinding(null);
            return;
          }
        }
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [rebinding, hud.settings.controllerBindings, onUpdateSettings]);

  // Draw interactive full state map when on Map tab
  useEffect(() => {
    if (tab !== 'map' || hud.pendingChoice) return;
    const canvas = mapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx + 600) / 1180) * w,
      ((wz + 540) / 1040) * h,
    ];

    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, w, h);

    // Mainland (expanded 1.5km coastal state)
    const [m1x, m1y] = toPx(-560, -520);
    const [m2x, m2y] = toPx(152, 445);
    ctx.fillStyle = '#2d3b32';
    ctx.fillRect(m1x, m1y, m2x - m1x, m2y - m1y);

    // Beach
    const [b1x, b1y] = toPx(118, -360);
    const [b2x, b2y] = toPx(154, 420);
    ctx.fillStyle = '#c8b083';
    ctx.fillRect(b1x, b1y, b2x - b1x, b2y - b1y);

    // Marina Island
    const [ix, iy] = toPx(355, 5);
    ctx.fillStyle = '#2d3b32';
    ctx.beginPath();
    ctx.ellipse(ix, iy, (88 / 1180) * w, (132 / 1040) * h, 0, 0, Math.PI * 2);
    ctx.fill();

    // Palm Key South Island
    const [pkx, pky] = toPx(395, 275);
    ctx.fillStyle = '#2d3b32';
    ctx.beginPath();
    ctx.ellipse(pkx, pky, (102 / 1180) * w, (102 / 1040) * h, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bayou
    const [byx, byy] = toPx(-310, 260);
    ctx.fillStyle = '#1f4d3f';
    ctx.beginPath();
    ctx.ellipse(byx, byy, 58, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Airport runway
    const [rwX, rwY] = toPx(-128, -328);
    ctx.fillStyle = '#475569';
    ctx.fillRect(rwX, rwY, (255 / 1180) * w, (26 / 1040) * h);

    // Roads
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (const seg of ROAD_SEGMENTS) {
      const [x1, y1] = toPx(seg.x1, seg.z1);
      const [x2, y2] = toPx(seg.x2, seg.z2);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();

    // Bridge
    const [br1, brz] = toPx(BRIDGE_X_START, BRIDGE_Z);
    const [br2] = toPx(BRIDGE_X_END, BRIDGE_Z);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(br1, brz);
    ctx.lineTo(br2, brz);
    ctx.stroke();

    // District names
    ctx.font = '600 10px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    for (const d of DISTRICTS) {
      const [dx, dy] = toPx(d.x, d.z);
      ctx.fillStyle = 'rgba(246,243,238,0.85)';
      ctx.fillText(d.name, dx, dy);
    }

    // Zones
    for (const z of INTERACTIVE_ZONES) {
      const [zx, zy] = toPx(z.x, z.z);
      ctx.fillStyle = z.color;
      ctx.beginPath();
      ctx.arc(zx, zy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Prominent character home markers (Lucas's Home & Maya's Home)
    const homes = [
      { label: "Lucas's Home", x: HOUSE_POS.x, z: HOUSE_POS.z, color: '#f59e0b' },
      { label: "Maya's Home", x: MAYA_HOME_POS.x, z: MAYA_HOME_POS.z, color: '#14b8a6' },
    ];
    for (const home of homes) {
      const [hx, hy] = toPx(home.x, home.z);
      ctx.fillStyle = home.color;
      ctx.strokeStyle = '#0b1117';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, hy - 7);
      ctx.lineTo(hx + 6.5, hy - 1);
      ctx.lineTo(hx + 6.5, hy + 6);
      ctx.lineTo(hx - 6.5, hy + 6);
      ctx.lineTo(hx - 6.5, hy - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 10px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(7, 11, 17, 0.92)';
      ctx.strokeText(home.label, hx, hy - 10);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(home.label, hx, hy - 10);
    }

    // Active Mission Beacon
    if (hud.activeMission) {
      const [mx, my] = toPx(hud.activeMission.targetX, hud.activeMission.targetZ);
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0b1117';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player Marker
    const [px, py] = toPx(hud.playerPos.x, hud.playerPos.z);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [tab, hud.pendingChoice, hud.playerPos, hud.activeMission]);

  // Story choice prompt overrides normal tabs
  if (hud.pendingChoice) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
        <div className="hud-panel rounded-xl max-w-lg w-full p-6">
          <div className="text-xs uppercase tracking-widest text-[#fde68a] font-semibold">
            Story Choice
          </div>
          <h2 className="mt-1 font-display text-3xl font-bold text-[#f6f3ee]">
            {hud.pendingChoice.prompt}
          </h2>
          <div className="mt-5 grid gap-3">
            {hud.pendingChoice.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onResolveChoice(opt.id)}
                className="p-4 rounded-lg border border-white/15 bg-[#131b26] hover:border-[#f59e0b] text-left transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-[#f6f3ee]">{opt.label}</span>
                  <span className="font-mono-tabular text-xs text-[#86efac]">
                    +${opt.rewardBonus.toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#b0bcc9]">{opt.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const currentStyle = hud.characterStyles[hud.protagonist];

  const tabs: { id: TabId; label: string; icon: typeof MapIcon }[] = [
    { id: 'map', label: 'Map', icon: MapIcon },
    { id: 'missions', label: 'Missions', icon: Target },
    { id: 'style', label: 'Garage & Style', icon: Sparkles },
    { id: 'saves', label: 'Saves', icon: Save },
    { id: 'settings', label: 'Settings', icon: Settings2 },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090e]/82 p-3 sm:p-6">
      <div className="hud-panel rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-3 overflow-x-auto">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  tab === id
                    ? 'bg-[#f59e0b] text-[#0b1117]'
                    : 'text-[#b0bcc9] hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#f6f3ee]"
            >
              <Play className="w-3.5 h-3.5" />
              Resume
            </button>
            <button
              type="button"
              aria-label="Close pause menu"
              onClick={onResume}
              className="p-1.5 rounded-md text-[#b0bcc9] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'map' && (
            <div className="grid md:grid-cols-[1fr_240px] gap-4">
              <div className="rounded-lg overflow-hidden border border-white/10 bg-[#0c4a6e]">
                <canvas ref={mapRef} width={560} height={420} className="w-full h-auto block" />
              </div>
              <div className="flex flex-col gap-1.5 max-h-[420px] overflow-y-auto pr-1">
                <div className="text-xs font-semibold text-[#fde68a] mb-0.5 flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5" />
                  Homes &amp; Fast Travel
                </div>
                {FAST_TELEPORT_LOCATIONS.map((spot) => {
                  const isHome = spot.id === 'lucas_home' || spot.id === 'maya_home';
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => onFastTravel(spot.x, spot.z, spot.label)}
                      className={`px-3 py-2 rounded-md border text-left text-xs text-[#f6f3ee] flex items-center justify-between gap-2 transition-colors ${
                        isHome
                          ? 'bg-[#1a2230] border-[#f59e0b]/45 hover:border-[#f59e0b]'
                          : 'bg-[#131b26] border-white/10 hover:border-[#f59e0b]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{spot.label}</div>
                        {isHome && (
                          <div className="text-[10px] text-[#9fb0c2] truncate">{spot.subtitle}</div>
                        )}
                      </div>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: spot.color }} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'missions' && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {MISSIONS.map((m) => {
                const done = hud.completedMissions.includes(m.id);
                const active = hud.activeMission?.id === m.id;
                return (
                  <div
                    key={m.id}
                    className={`p-4 rounded-lg border flex flex-col justify-between gap-3 ${
                      active
                        ? 'bg-[#1a2230] border-[#f59e0b]'
                        : 'bg-[#131b26] border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#9fb0c2]">
                        <span>
                          {m.type === 'main' ? 'Story Mission' : 'Side Mission'} · {PROTAGONISTS[m.protagonist].name}
                        </span>
                        <span className="font-mono-tabular text-[#86efac]">
                          ${m.reward.toLocaleString()}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-[#f6f3ee] flex items-center gap-1.5">
                        {m.title}
                        {done && <Check className="w-4 h-4 text-[#22c55e]" />}
                      </h3>
                      <p className="mt-1 text-xs text-[#b0bcc9] leading-relaxed">{m.summary}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartMission(m.id)}
                      className="self-start px-3.5 py-1.5 rounded-md bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0b1117] text-xs font-bold"
                    >
                      {active ? 'Restart' : done ? 'Replay' : 'Start'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'style' && (
            <div className="grid md:grid-cols-2 gap-6">
              {/* Protagonist Customization */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#f6f3ee]">Protagonist</h3>
                  <div className="flex gap-1.5">
                    {(['lucas', 'maya'] as ProtagonistId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSwitchProtagonist(id)}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          hud.protagonist === id
                            ? 'bg-[#f59e0b] text-[#0b1117]'
                            : 'bg-white/10 text-[#d1dbe6]'
                        }`}
                      >
                        {PROTAGONISTS[id].name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Jacket Color</div>
                  <div className="flex flex-wrap gap-2">
                    {PAINT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateCharacterStyle({ jacket: c })}
                        className={`w-7 h-7 rounded-full border-2 ${
                          currentStyle.jacket === c ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Hair Style &amp; Color</div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {(['short', 'fade', 'ponytail', 'buzz'] as CharacterStyle['hairStyle'][]).map((hs) => (
                      <button
                        key={hs}
                        type="button"
                        onClick={() => onUpdateCharacterStyle({ hairStyle: hs })}
                        className={`px-2.5 py-1 rounded text-xs capitalize ${
                          currentStyle.hairStyle === hs
                            ? 'bg-[#14b8a6] text-[#0b1117] font-semibold'
                            : 'bg-white/10 text-[#d1dbe6]'
                        }`}
                      >
                        {hs}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateCharacterStyle({ hair: c })}
                        className={`w-6 h-6 rounded-full border-2 ${
                          currentStyle.hair === c ? 'border-white' : 'border-transparent'
                        }`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#e6edf5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={currentStyle.glasses}
                    onChange={(e) => onUpdateCharacterStyle({ glasses: e.target.checked })}
                    className="accent-[#f59e0b]"
                  />
                  Wear Sunglasses
                </label>
              </div>

              {/* Vehicle Garage & Customization */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#f6f3ee]">Garage &amp; Vehicle Customs</h3>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Body Paint</div>
                  <div className="flex flex-wrap gap-2">
                    {PAINT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateVehicleStyle({ paint: c })}
                        className={`w-7 h-7 rounded-full border-2 ${
                          hud.vehicleStyle.paint === c ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Wheel Finish</div>
                  <div className="flex gap-2">
                    {WHEEL_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateVehicleStyle({ wheels: c })}
                        className={`w-7 h-7 rounded-full border-2 ${
                          hud.vehicleStyle.wheels === c ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ background: c }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Deliver Vehicle Nearby</div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['sports', 'suv', 'truck', 'motorcycle', 'boat', 'helicopter'] as VehicleKind[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          onSpawnVehicle(k);
                          onResume();
                        }}
                        className="px-3 py-2 rounded-md bg-[#131b26] hover:border-[#f59e0b] border border-white/10 text-xs text-[#f6f3ee] flex items-center gap-2"
                      >
                        <CarFront className="w-3.5 h-3.5 text-[#f59e0b]" />
                        {VEHICLE_SPECS[k].name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'saves' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { id: 'auto', label: 'Auto Save' },
                { id: 'slot1', label: 'Slot 1' },
                { id: 'slot2', label: 'Slot 2' },
                { id: 'slot3', label: 'Slot 3' },
              ].map((slot) => {
                const existing = saves.find((s) => s.slotId === slot.id);
                return (
                  <div
                    key={slot.id}
                    className="p-4 rounded-lg bg-[#131b26] border border-white/10 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm text-[#f6f3ee]">{slot.label}</div>
                      {existing ? (
                        <div className="mt-1 text-xs text-[#b0bcc9] font-mono-tabular">
                          {PROTAGONISTS[existing.protagonist].name} · ${existing.cash.toLocaleString()} ·{' '}
                          {existing.completedMissions.length} missions
                          <div className="text-[10px] text-[#7f93a8] mt-0.5">{existing.savedAt}</div>
                        </div>
                      ) : (
                        <div className="mt-1 text-xs text-[#7f93a8]">Empty slot</div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {slot.id !== 'auto' && (
                        <button
                          type="button"
                          onClick={() => onSaveGame(slot.id, slot.label)}
                          className="px-3 py-1.5 rounded bg-[#f59e0b] text-[#0b1117] text-xs font-bold"
                        >
                          Save
                        </button>
                      )}
                      {existing && (
                        <button
                          type="button"
                          onClick={() => onLoadGame(slot.id)}
                          className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-[#f6f3ee] text-xs font-semibold"
                        >
                          Load
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#f6f3ee]">iPhone XR &amp; Performance</h3>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Graphics Preset</div>
                  <div className="flex gap-1.5">
                    {(['low', 'medium', 'high'] as GraphicsPreset[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onUpdateSettings({ graphicsPreset: p })}
                        className={`flex-1 py-2 rounded-md text-xs font-semibold capitalize ${
                          hud.settings.graphicsPreset === p
                            ? 'bg-[#f59e0b] text-[#0b1117]'
                            : 'bg-white/10 text-[#d1dbe6]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Frame Rate Target</div>
                  <div className="flex gap-1.5">
                    {([30, 60] as (30 | 60)[]).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => onUpdateSettings({ targetFps: fps })}
                        className={`flex-1 py-2 rounded-md text-xs font-semibold ${
                          hud.settings.targetFps === fps
                            ? 'bg-[#14b8a6] text-[#0b1117]'
                            : 'bg-white/10 text-[#d1dbe6]'
                        }`}
                      >
                        {fps} FPS {fps === 30 ? '(Thermal)' : ''}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex items-center justify-between text-xs text-[#e6edf5]">
                  <span>Dynamic Resolution Scaling</span>
                  <input
                    type="checkbox"
                    checked={hud.settings.dynamicResolution}
                    onChange={(e) => onUpdateSettings({ dynamicResolution: e.target.checked })}
                    className="accent-[#f59e0b]"
                  />
                </label>
                <div className="text-xs text-[#9fb0c2] font-mono-tabular">
                  Live Frame Rate: {hud.fps} FPS · Render Scale: {Math.round(hud.resScale * 100)}%
                  {hud.hasController ? ' · Controller Connected' : ''}
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Touch Controls</div>
                  <div className="flex gap-1.5">
                    {(['auto', 'on', 'off'] as GameSettings['showTouchControls'][]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateSettings({ showTouchControls: mode })}
                        className={`flex-1 py-1.5 rounded-md text-xs capitalize ${
                          hud.settings.showTouchControls === mode
                            ? 'bg-[#f59e0b] text-[#0b1117] font-semibold'
                            : 'bg-white/10 text-[#d1dbe6]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[#f6f3ee] flex items-center gap-1.5">
                  <CloudSun className="w-4 h-4 text-[#f59e0b]" />
                  Audio, Time &amp; Weather
                </h3>
                <div>
                  <div className="flex justify-between text-xs text-[#9fb0c2] mb-1">
                    <span>Master Volume</span>
                    <span className="font-mono-tabular">{Math.round(hud.settings.masterVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={hud.settings.masterVolume}
                    onChange={(e) => onUpdateSettings({ masterVolume: parseFloat(e.target.value) })}
                    className="w-full accent-[#f59e0b]"
                  />
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Radio Station</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {RADIO_STATIONS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onUpdateSettings({ radioStation: s.id })}
                        className={`px-2.5 py-1.5 rounded-md text-xs text-left ${
                          hud.settings.radioStation === s.id
                            ? 'bg-[#1a2230] border border-[#f59e0b] text-[#f6f3ee]'
                            : 'bg-white/5 border border-transparent text-[#b0bcc9]'
                        }`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Time of Day</div>
                  <div className="flex gap-1.5">
                    {[
                      { label: 'Dawn', t: 6.5 },
                      { label: 'Noon', t: 12.5 },
                      { label: 'Sunset', t: 17.6 },
                      { label: 'Night', t: 22.5 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onSetTimeWeather(preset.t, undefined)}
                        className="flex-1 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs text-[#f6f3ee]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9fb0c2] mb-1.5">Weather</div>
                  <div className="flex gap-1.5">
                    {(['clear', 'rain', 'storm', 'fog'] as WeatherType[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onSetTimeWeather(undefined, w)}
                        className={`flex-1 py-1.5 rounded text-xs capitalize ${
                          hud.weather === w
                            ? 'bg-[#14b8a6] text-[#0b1117] font-semibold'
                            : 'bg-white/10 text-[#f6f3ee]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* DualShock 4 / Gamepad Controller Settings */}
              <div className="md:col-span-2 pt-5 border-t border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#f6f3ee] flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4 text-[#f59e0b]" />
                    DualShock 4 / Gamepad Controller
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded ${
                        hud.hasController
                          ? 'bg-[#14532d] text-[#86efac]'
                          : 'bg-white/10 text-[#9fb0c2]'
                      }`}
                    >
                      {hud.hasController
                        ? hud.controllerName
                          ? hud.controllerName.slice(0, 34)
                          : 'Controller Connected'
                        : 'No Controller Detected'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRebinding(null);
                        onUpdateSettings({
                          controllerBindings: { ...DEFAULT_CONTROLLER_BINDINGS },
                        });
                      }}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] text-[#f6f3ee] flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <div className="flex justify-between text-xs text-[#9fb0c2] mb-1">
                      <span>Aim Sensitivity</span>
                      <span className="font-mono-tabular">{hud.settings.aimSensitivity.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={2.0}
                      step={0.05}
                      value={hud.settings.aimSensitivity}
                      onChange={(e) => onUpdateSettings({ aimSensitivity: parseFloat(e.target.value) })}
                      className="w-full accent-[#f59e0b]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-[#9fb0c2] mb-1">
                      <span>Stick Deadzone</span>
                      <span className="font-mono-tabular">{hud.settings.controllerDeadzone.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.35}
                      step={0.01}
                      value={hud.settings.controllerDeadzone}
                      onChange={(e) => onUpdateSettings({ controllerDeadzone: parseFloat(e.target.value) })}
                      className="w-full accent-[#f59e0b]"
                    />
                  </div>
                  <label className="flex items-center justify-between text-xs text-[#e6edf5] sm:pt-4 cursor-pointer">
                    <span>Invert Y Axis</span>
                    <input
                      type="checkbox"
                      checked={hud.settings.invertY}
                      onChange={(e) => onUpdateSettings({ invertY: e.target.checked })}
                      className="accent-[#f59e0b]"
                    />
                  </label>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {BIND_ACTIONS.map(({ key, label }) => {
                    const active = rebinding === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setRebinding(active ? null : key)}
                        className={`px-3 py-2 rounded-md border text-left text-xs flex items-center justify-between transition-colors ${
                          active
                            ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#fde68a]'
                            : 'bg-[#131b26] border-white/10 hover:border-white/30 text-[#f6f3ee]'
                        }`}
                      >
                        <span>{label}</span>
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#fde68a]">
                          {active ? 'Press button…' : buttonLabel(hud.settings.controllerBindings[key])}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-[#8fa1b5] leading-relaxed">
                  Touch controls hide automatically in <strong className="text-[#cbd5e1]">Auto</strong> mode when a controller is detected. Standard Gamepad API mapping is active; physical DualShock 4 Bluetooth pairing on iPhone XR must be tested on device after installing the signed build.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
