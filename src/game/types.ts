export type GameMode = 'title' | 'playing' | 'paused' | 'cutscene' | 'busted' | 'wasted';

export type ProtagonistId = 'lucas' | 'maya';

export type WeatherType = 'clear' | 'rain' | 'storm' | 'fog';

export type GraphicsPreset = 'low' | 'medium' | 'high';

export type RadioStationId = 'off' | 'solis' | 'bayou' | 'pier';

export type VehicleKind =
  | 'sports'
  | 'suv'
  | 'truck'
  | 'motorcycle'
  | 'police'
  | 'boat'
  | 'helicopter';

export type IndicatorState = 'off' | 'left' | 'right' | 'hazard';

export type WeaponId =
  | 'unarmed'
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'rpg';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  fireRate: number; // seconds between shots
  magSize: number;
  reserveMax: number;
  reloadTime: number;
  range: number;
  spread: number;
  pellets: number;
  knockback: number;
  explosive?: boolean;
  automatic?: boolean;
  accent: string;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  unarmed: {
    id: 'unarmed',
    name: 'Hands',
    shortName: 'FIST',
    damage: 28,
    fireRate: 0.45,
    magSize: 0,
    reserveMax: 0,
    reloadTime: 0,
    range: 3.2,
    spread: 0,
    pellets: 1,
    knockback: 11,
    accent: '#94a3b8',
  },
  pistol: {
    id: 'pistol',
    name: 'Solis 9mm',
    shortName: '9MM',
    damage: 34,
    fireRate: 0.24,
    magSize: 15,
    reserveMax: 150,
    reloadTime: 1.1,
    range: 75,
    spread: 0.025,
    pellets: 1,
    knockback: 12,
    accent: '#cbd5e1',
  },
  smg: {
    id: 'smg',
    name: 'Viper SMG',
    shortName: 'SMG',
    damage: 22,
    fireRate: 0.085,
    magSize: 36,
    reserveMax: 320,
    reloadTime: 1.35,
    range: 62,
    spread: 0.055,
    pellets: 1,
    knockback: 9,
    automatic: true,
    accent: '#38bdf8',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Breacher 12G',
    shortName: 'SHG',
    damage: 24,
    fireRate: 0.72,
    magSize: 8,
    reserveMax: 64,
    reloadTime: 1.65,
    range: 34,
    spread: 0.14,
    pellets: 6,
    knockback: 22,
    accent: '#f97316',
  },
  rifle: {
    id: 'rifle',
    name: 'Apex Carbine',
    shortName: 'AR',
    damage: 38,
    fireRate: 0.125,
    magSize: 30,
    reserveMax: 270,
    reloadTime: 1.5,
    range: 120,
    spread: 0.028,
    pellets: 1,
    knockback: 15,
    automatic: true,
    accent: '#22c55e',
  },
  sniper: {
    id: 'sniper',
    name: 'Longshot .50',
    shortName: 'SNP',
    damage: 145,
    fireRate: 1.05,
    magSize: 5,
    reserveMax: 35,
    reloadTime: 1.85,
    range: 240,
    spread: 0.004,
    pellets: 1,
    knockback: 28,
    accent: '#eab308',
  },
  rpg: {
    id: 'rpg',
    name: 'RPG-7 Breaker',
    shortName: 'RPG',
    damage: 260,
    fireRate: 1.45,
    magSize: 1,
    reserveMax: 16,
    reloadTime: 1.9,
    range: 160,
    spread: 0.015,
    pellets: 1,
    knockback: 34,
    explosive: true,
    accent: '#ef4444',
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'unarmed',
  'pistol',
  'smg',
  'shotgun',
  'rifle',
  'sniper',
  'rpg',
];

export interface ProtagonistConfig {
  id: ProtagonistId;
  name: string;
  role: string;
  bio: string;
  defaultJacket: string;
  defaultPants: string;
  defaultHair: string;
  skinTone: string;
  accent: string;
}

export const PROTAGONISTS: Record<ProtagonistId, ProtagonistConfig> = {
  lucas: {
    id: 'lucas',
    name: 'Lucas Vega',
    role: 'Getaway Driver',
    bio: 'Former harbor street racer chasing one clean exit off the coast.',
    defaultJacket: '#c2410c',
    defaultPants: '#1e293b',
    defaultHair: '#1f1612',
    skinTone: '#d49a6a',
    accent: '#f97316',
  },
  maya: {
    id: 'maya',
    name: 'Maya Brooks',
    role: 'Coastal Fixer',
    bio: 'Sharp-tongued broker who knows every dock, runway, and blind spot.',
    defaultJacket: '#0f766e',
    defaultPants: '#1e2430',
    defaultHair: '#2b1b17',
    skinTone: '#c6865b',
    accent: '#14b8a6',
  },
};

export interface CharacterStyle {
  jacket: string;
  pants: string;
  hair: string;
  hairStyle: 'short' | 'fade' | 'ponytail' | 'buzz';
  glasses: boolean;
}

export interface VehicleStyle {
  paint: string;
  wheels: string;
}

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  maxSpeed: number; // m/s
  accel: number;
  brake: number;
  reverseSpeed: number;
  turnRate: number;
  mass: number;
  health: number;
  length: number;
  width: number;
  height: number;
  grip: number;
  isWater?: boolean;
  isAir?: boolean;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  sports: {
    kind: 'sports',
    name: 'Apex GT',
    maxSpeed: 42,
    accel: 22,
    brake: 32,
    reverseSpeed: 12,
    turnRate: 2.35,
    mass: 1.2,
    health: 120,
    length: 4.5,
    width: 2.0,
    height: 1.28,
    grip: 7.5,
  },
  suv: {
    kind: 'suv',
    name: 'Coastline X',
    maxSpeed: 31,
    accel: 15,
    brake: 24,
    reverseSpeed: 10,
    turnRate: 1.85,
    mass: 2.1,
    health: 185,
    length: 4.7,
    width: 2.15,
    height: 1.9,
    grip: 6.2,
  },
  truck: {
    kind: 'truck',
    name: 'Hauler 4x4',
    maxSpeed: 29,
    accel: 14,
    brake: 22,
    reverseSpeed: 10,
    turnRate: 1.7,
    mass: 2.4,
    health: 210,
    length: 5.2,
    width: 2.2,
    height: 1.95,
    grip: 5.8,
  },
  motorcycle: {
    kind: 'motorcycle',
    name: 'Viper R',
    maxSpeed: 40,
    accel: 26,
    brake: 30,
    reverseSpeed: 7,
    turnRate: 3.1,
    mass: 0.45,
    health: 75,
    length: 2.2,
    width: 0.85,
    height: 1.2,
    grip: 8.2,
  },
  police: {
    kind: 'police',
    name: 'SC-PD Cruiser',
    maxSpeed: 38,
    accel: 19,
    brake: 28,
    reverseSpeed: 11,
    turnRate: 2.15,
    mass: 1.65,
    health: 165,
    length: 4.7,
    width: 2.02,
    height: 1.5,
    grip: 7.1,
  },
  boat: {
    kind: 'boat',
    name: 'KeyRunner',
    maxSpeed: 32,
    accel: 14,
    brake: 12,
    reverseSpeed: 8,
    turnRate: 1.95,
    mass: 1.8,
    health: 150,
    length: 6.0,
    width: 2.35,
    height: 1.4,
    grip: 3.2,
    isWater: true,
  },
  helicopter: {
    kind: 'helicopter',
    name: 'SkyHawk',
    maxSpeed: 44,
    accel: 16,
    brake: 14,
    reverseSpeed: 14,
    turnRate: 1.9,
    mass: 2.0,
    health: 170,
    length: 7.6,
    width: 2.6,
    height: 2.9,
    grip: 2.8,
    isAir: true,
  },
};

export interface RadioStationInfo {
  id: RadioStationId;
  name: string;
  genre: string;
  accent: string;
}

export const RADIO_STATIONS: RadioStationInfo[] = [
  { id: 'solis', name: 'Solis FM', genre: 'Sunset Synth', accent: '#f59e0b' },
  { id: 'bayou', name: 'Bayou Bass', genre: 'Coastal Beat', accent: '#14b8a6' },
  { id: 'pier', name: 'Pier Lounge', genre: 'Chill Rhodes', accent: '#fb7185' },
  { id: 'off', name: 'Radio Off', genre: 'Ambient Only', accent: '#94a3b8' },
];

export interface DialogueLine {
  speaker: string;
  speakerColor: string;
  text: string;
  duration: number;
  camOffset?: [number, number, number];
}

export interface MissionChoiceOption {
  id: string;
  label: string;
  description: string;
  rewardBonus: number;
  wantedDelta: number;
}

export interface MissionDef {
  id: string;
  title: string;
  type: 'main' | 'side';
  protagonist: ProtagonistId;
  summary: string;
  objective: string;
  targetX: number;
  targetZ: number;
  targetRadius: number;
  reward: number;
  wantedOnStart?: number;
  wantedOnReach?: number;
  requiresVehicleKind?: VehicleKind;
  timeLimit?: number;
  spawnVehicle?: { kind: VehicleKind; x: number; z: number; yaw: number; paint?: string };
  introCutscene: DialogueLine[];
  outroDialogue: DialogueLine[];
  choice?: {
    prompt: string;
    options: [MissionChoiceOption, MissionChoiceOption];
  };
}

export interface DistrictInfo {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  color: string;
}

export interface InteractiveZone {
  id: string;
  kind: 'garage' | 'boutique' | 'diner' | 'nightclub' | 'gas' | 'marina' | 'helipad' | 'safehouse' | 'house';
  label: string;
  x: number;
  z: number;
  radius: number;
  color: string;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'police' | 'civilian' | 'mission' | 'zone' | 'vehicle' | 'boat' | 'heli' | 'event';
  color: string;
  yaw?: number;
  label?: string;
}

export type PoliceAlertState = 'clear' | 'patrol' | 'pursuit' | 'search' | 'arresting';

export interface ControllerBindings {
  jump: number;       // Cross (0)
  crouch: number;     // Circle (1)
  interact: number;   // Square (2)
  enterExit: number;  // Triangle (3)
  weaponWheel: number;// L1 (4)
  sprint: number;     // R1 (5)
  aim: number;        // L2 (6)
  fire: number;       // R2 (7)
  camera: number;     // Share/Select (8)
  pause: number;      // Options/Start (9)
  reload: number;     // R3 (11) or Square tap
}

export const DEFAULT_CONTROLLER_BINDINGS: ControllerBindings = {
  jump: 0,
  crouch: 1,
  interact: 2,
  enterExit: 3,
  weaponWheel: 4,
  sprint: 5,
  aim: 6,
  fire: 7,
  camera: 8,
  pause: 9,
  reload: 11,
};

export interface GameSettings {
  graphicsPreset: GraphicsPreset;
  dynamicResolution: boolean;
  targetFps: 30 | 60;
  masterVolume: number;
  radioStation: RadioStationId;
  muted: boolean;
  showTouchControls: 'auto' | 'on' | 'off';
  cameraSensitivity: number;
  aimSensitivity: number;
  invertY: boolean;
  controllerDeadzone: number;
  controllerBindings: ControllerBindings;
}

export interface SaveSlotData {
  slotId: string;
  label: string;
  savedAt: string;
  protagonist: ProtagonistId;
  cash: number;
  health: number;
  armor: number;
  position: { x: number; y: number; z: number; yaw: number };
  completedMissions: string[];
  activeMissionId: string | null;
  storyChoices: Record<string, string>;
  characterStyles: Record<ProtagonistId, CharacterStyle>;
  vehicleStyle: VehicleStyle;
  ownedVehicles: VehicleKind[];
  unlockedHomes?: string[];
  timeOfDay: number;
  weather: WeatherType;
  settings: GameSettings;
}

export interface HudSnapshot {
  mode: GameMode;
  protagonist: ProtagonistId;
  cash: number;
  health: number;
  armor: number;
  stamina: number;
  wantedLevel: number;
  wantedCooldown: number; // 0-1 evading progress
  isInSight: boolean;
  policeState: PoliceAlertState;
  bustProgress: number; // 0..1 escalating detainment meter (never instant on contact!)
  arrestWarning: string | null;
  district: string;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  inVehicle: boolean;
  vehicleName: string;
  vehicleKind: VehicleKind | null;
  vehicleHealth: number;
  vehicleDamageZones: { front: number; rear: number; left: number; right: number; windows: number };
  speedKmh: number;
  gear: number;
  altitude: number;
  headlights: boolean;
  indicator: IndicatorState;
  radioStation: RadioStationId;
  isSwimming: boolean;
  isCrouching: boolean;
  isResting: boolean;
  interactPrompt: string | null;
  activeZone: InteractiveZone | null;
  activeMission: MissionDef | null;
  missionDistance: number;
  missionTimer: number | null;
  completedMissions: string[];
  storyChoices: Record<string, string>;
  pendingChoice: { missionId: string; prompt: string; options: [MissionChoiceOption, MissionChoiceOption] } | null;
  dialogue: DialogueLine | null;
  banner: { title: string; subtitle: string; color: string } | null;
  playerPos: { x: number; z: number; yaw: number };
  blips: MinimapBlip[];
  fps: number;
  resScale: number;
  characterStyles: Record<ProtagonistId, CharacterStyle>;
  vehicleStyle: VehicleStyle;
  ownedVehicles: VehicleKind[];
  unlockedHomes: string[];
  settings: GameSettings;
  hasController: boolean;
  controllerName: string;
  controllerRightStick: { x: number; y: number };
  saveToast: string | null;
  travelLabel: string | null; // non-null during brief fast-travel loading transition
  weaponId: WeaponId;
  ammo: number;
  reserveAmmo: number;
  reloading: boolean;
  isAiming: boolean;
  ragdollActive: boolean;
  weaponStats: Record<WeaponId, { mag: number; reserve: number }>;
  hitMarkerTimer: number;
  killCount: number;
  cameraMode: 'chase' | 'cockpit';
}
