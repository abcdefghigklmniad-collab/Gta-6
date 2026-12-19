/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { SolarisEngine } from './game/engine';
import { HudSnapshot, ProtagonistId, SaveSlotData } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { HudOverlay } from './components/HudOverlay';
import { MobileControls } from './components/MobileControls';
import { PauseMenu } from './components/PauseMenu';
import { WeaponWheel } from './components/WeaponWheel';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarisEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [selectedTitleChar, setSelectedTitleChar] = useState<ProtagonistId>('lucas');
  const [saves, setSaves] = useState<SaveSlotData[]>([]);
  const [weaponWheelOpen, setWeaponWheelOpen] = useState(false);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new SolarisEngine(el, (snap) => {
      setHud(snap);
    });
    engine.setWeaponWheelCallback((open) => {
      setWeaponWheelOpen(open);
    });
    engineRef.current = engine;
    setSaves(engine.listSaves());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const setWheelOpen = (open: boolean) => {
    setWeaponWheelOpen(open);
    engineRef.current?.setWeaponWheelOpen(open);
  };

  // Close wheel if leaving gameplay mode
  useEffect(() => {
    if (hud?.mode !== 'playing' && weaponWheelOpen) {
      setWheelOpen(false);
    }
    if (hud?.mode === 'paused' || hud?.mode === 'title') {
      setSaves(engineRef.current?.listSaves() ?? []);
    }
  }, [hud?.mode, weaponWheelOpen]);

  // Tab / Q opens radial Weapon Wheel during gameplay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hud?.mode !== 'playing') return;
      if (e.code === 'Tab' || e.code === 'KeyQ') {
        e.preventDefault();
        if (!e.repeat) {
          setWeaponWheelOpen((prev) => {
            const next = !prev;
            engineRef.current?.setWeaponWheelOpen(next);
            return next;
          });
        }
      } else if (e.code === 'Escape' && weaponWheelOpen) {
        setWheelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud?.mode, weaponWheelOpen]);

  const showTouch =
    hud?.mode === 'playing' &&
    (hud.settings.showTouchControls === 'on' ||
      (hud.settings.showTouchControls === 'auto' && isTouchDevice && !hud.hasController));

  const hasAutoSave = saves.some((s) => s.slotId === 'auto' || s.slotId.startsWith('slot'));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1117]">
      {/* Isolated WebGL viewport container so React HUD never tears down the canvas */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {hud?.mode === 'title' && (
        <TitleScreen
          selectedProtagonist={selectedTitleChar}
          hasSave={hasAutoSave}
          onSelectProtagonist={(id) => {
            setSelectedTitleChar(id);
            engineRef.current?.switchProtagonist(id, false);
          }}
          onStart={() => engineRef.current?.startGame(selectedTitleChar)}
          onContinue={() => {
            const first = saves.find((s) => s.slotId === 'auto') ?? saves[0];
            if (first) engineRef.current?.loadGame(first.slotId);
            else engineRef.current?.startGame(selectedTitleChar);
          }}
        />
      )}

      {hud && hud.mode !== 'title' && (
        <HudOverlay
          hud={hud}
          showTouch={Boolean(showTouch)}
          onPause={() => engineRef.current?.setMode('paused')}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onCycleRadio={() => engineRef.current?.cycleRadio()}
          onSwitchChar={() =>
            engineRef.current?.switchProtagonist(hud.protagonist === 'lucas' ? 'maya' : 'lucas')
          }
          onSkipCutscene={() => engineRef.current?.skipCutscene()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onRespawn={() => engineRef.current?.respawnAfterFail()}
          onOpenWeaponWheel={() => setWheelOpen(!weaponWheelOpen)}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onFastTravel={(x, z, label) => engineRef.current?.fastTravel(x, z, label)}
        />
      )}

      {hud?.mode === 'playing' && (
        <WeaponWheel
          open={weaponWheelOpen}
          activeWeapon={hud.weaponId}
          weaponStats={hud.weaponStats}
          hasController={hud.hasController}
          controllerRightStick={hud.controllerRightStick}
          onSelect={(id) => engineRef.current?.selectWeapon(id)}
          onClose={() => setWheelOpen(false)}
        />
      )}

      {showTouch && hud && (
        <MobileControls
          inVehicle={hud.inVehicle}
          vehicleKind={hud.vehicleKind}
          interactPrompt={hud.interactPrompt}
          isAiming={hud.isAiming}
          onInput={(partial) => engineRef.current?.setMobileInput(partial)}
          onInteract={() => engineRef.current?.triggerInteract()}
          onJump={() => engineRef.current?.triggerJump()}
          onCrouch={() => engineRef.current?.triggerCrouch()}
          onHorn={() => engineRef.current?.triggerHorn()}
          onLights={() => engineRef.current?.toggleHeadlights()}
          onFire={() => engineRef.current?.triggerFire()}
          onOpenWeaponWheel={() => setWheelOpen(true)}
          onReload={() => engineRef.current?.reloadWeapon()}
          onToggleAim={() => engineRef.current?.toggleAim()}
        />
      )}

      {hud?.mode === 'paused' && (
        <PauseMenu
          hud={hud}
          saves={saves}
          onResume={() => engineRef.current?.setMode('playing')}
          onStartMission={(id) => engineRef.current?.startMission(id)}
          onResolveChoice={(optId) => engineRef.current?.resolveChoice(optId)}
          onFastTravel={(x, z, label) => engineRef.current?.fastTravel(x, z, label)}
          onSwitchProtagonist={(id) => engineRef.current?.switchProtagonist(id)}
          onUpdateCharacterStyle={(partial) => engineRef.current?.updateCharacterStyle(partial)}
          onUpdateVehicleStyle={(partial) => engineRef.current?.updateVehicleStyle(partial)}
          onSpawnVehicle={(kind) => engineRef.current?.spawnPersonalVehicle(kind)}
          onSaveGame={(slotId, label) => {
            engineRef.current?.saveGame(slotId, label);
            setSaves(engineRef.current?.listSaves() ?? []);
          }}
          onLoadGame={(slotId) => engineRef.current?.loadGame(slotId)}
          onUpdateSettings={(partial) => engineRef.current?.updateSettings(partial)}
          onSetTimeWeather={(t, w) => engineRef.current?.setTimeAndWeather(t, w)}
        />
      )}
    </div>
  );
}
