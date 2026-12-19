import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  CharacterStyle,
  DEFAULT_CONTROLLER_BINDINGS,
  DialogueLine,
  GameMode,
  GameSettings,
  GraphicsPreset,
  HudSnapshot,
  IndicatorState,
  InteractiveZone,
  MinimapBlip,
  MissionDef,
  PoliceAlertState,
  ProtagonistId,
  PROTAGONISTS,
  RadioStationId,
  SaveSlotData,
  VEHICLE_SPECS,
  VehicleKind,
  VehicleStyle,
  WEAPON_ORDER,
  WeaponId,
  WEAPONS,
  WeatherType,
} from './types';
import { createProceduralTextures, TextureBundle } from './textures';
import { SolarisAudio } from './audio';
import {
  buildCharacterModel,
  buildVehicleModel,
  hydrateVehicleWithGlb,
  applyCharacterStyle,
  setCharacterExpression,
  CharacterRig,
  VehicleRig,
} from './models';
import {
  clonePackagedModel,
  LoadedGlbEntry,
  loadPackagedModel,
  normalizeToHeight,
  PackagedModelKey,
} from './gltfLoader';
import { buildCoastalWorld, WorldHandles } from './worldBuilder';
import {
  getDistrictAt,
  getSurfaceType,
  groundHeightAt,
  INTERACTIVE_ZONES,
  PARKED_VEHICLES,
  STATIC_COLLIDERS,
  surfaceHeightAt,
  SurfaceType,
  TRAFFIC_ROUTES,
  WATER_Y,
  waveHeightAt,
  WORLD_HALF,
} from './worldData';
import { MISSIONS } from './missions';

const SAVE_PREFIX = 'solaris_coast_save_';
const DEFAULT_SETTINGS: GameSettings = {
  graphicsPreset: 'medium',
  dynamicResolution: true,
  targetFps: 30,
  masterVolume: 0.72,
  radioStation: 'solis',
  muted: false,
  showTouchControls: 'auto',
  cameraSensitivity: 1.0,
  aimSensitivity: 0.72,
  invertY: false,
  controllerDeadzone: 0.16,
  controllerBindings: { ...DEFAULT_CONTROLLER_BINDINGS },
};

const DEFAULT_STYLES: Record<ProtagonistId, CharacterStyle> = {
  lucas: {
    jacket: PROTAGONISTS.lucas.defaultJacket,
    pants: PROTAGONISTS.lucas.defaultPants,
    hair: PROTAGONISTS.lucas.defaultHair,
    hairStyle: 'short',
    glasses: false,
  },
  maya: {
    jacket: PROTAGONISTS.maya.defaultJacket,
    pants: PROTAGONISTS.maya.defaultPants,
    hair: PROTAGONISTS.maya.defaultHair,
    hairStyle: 'ponytail',
    glasses: true,
  },
};

const DEFAULT_VEHICLE_STYLE: VehicleStyle = {
  paint: '#f97316',
  wheels: '#d1d5db',
};

interface VehicleEntity {
  id: number;
  kind: VehicleKind;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  vy: number;
  steer: number;
  health: number;
  maxHealth: number;
  pitch: number;
  roll: number;
  deformation: number;
  damageZones?: { front: number; rear: number; left: number; right: number; windows: number };
  headlights: boolean;
  indicator: IndicatorState;
  isTraffic?: boolean;
  isPolice?: boolean;
  isPoliceChopper?: boolean;
  routeIdx?: number;
  routePt?: number;
  speedTarget?: number;
}

interface PedEntity {
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  dir: number;
  axis: 'x' | 'z';
  minCoord: number;
  maxCoord: number;
  phase: number;
  fleeTimer: number;
  hp: number;
  ragdoll: boolean;
  ragVx: number;
  ragVy: number;
  ragVz: number;
  ragSpinX: number;
  ragSpinZ: number;
  ragRotX: number;
  ragRotZ: number;
  ragTimer: number;
  homeX: number;
  homeZ: number;
  skelMixer?: THREE.AnimationMixer;
  skelRoot?: THREE.Group;
}

interface TracerFX {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface RocketEntity {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface Particle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale0: number;
  scale1: number;
}

export interface MobileInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  jump: boolean;
  crouch: boolean;
  gas: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  fire: boolean;
  aim: boolean;
}

// Reusable scratch math objects (zero GC in loop)
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _cTop = new THREE.Color();
const _cMid = new THREE.Color();
const _cHor = new THREE.Color();
const _cFog = new THREE.Color();

export class SolarisEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private textures!: TextureBundle;
  private world!: WorldHandles;
  private audio = new SolarisAudio();

  private isSoftwareGl = false;
  private frameId = 0;
  private isTimeoutFrame = false;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudThrottle = 0;
  private autoSaveTimer = 0;

  // Performance / dynamic res tracking
  private smoothDt = 0.033;
  private currentResScale = 1.0;

  // Game State
  private mode: GameMode = 'title';
  private protagonist: ProtagonistId = 'lucas';
  private cash = 2500;
  private health = 100;
  private armor = 60;
  private stamina = 100;
  private wantedLevel = 0;
  private wantedHeat = 0; // seconds since last seen
  private isInSight = false;
  private policeState: PoliceAlertState = 'clear';
  private bustProgress = 0; // 0..1 escalating detainment meter
  private arrestWarning: string | null = null;
  private arrestCutsceneTimer = 0;
  private lastSeenPos = { x: 92, z: -18 };
  private timeOfDay = 17.5; // Gorgeous golden hour start
  private weather: WeatherType = 'clear';
  private weatherTimer = 75;
  private lightningFlash = 0;
  private thunderTimer = 14;
  private trafficCycleTimer = 0;
  private nsGreen = true;

  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private characterStyles: Record<ProtagonistId, CharacterStyle> = {
    lucas: { ...DEFAULT_STYLES.lucas },
    maya: { ...DEFAULT_STYLES.maya },
  };
  private vehicleStyle: VehicleStyle = { ...DEFAULT_VEHICLE_STYLE };
  private ownedVehicles: VehicleKind[] = ['sports', 'motorcycle'];
  private unlockedHomes: string[] = ['lucas_home', 'maya_home'];

  // Player Physics
  private playerRig!: CharacterRig;
  private px = 92;
  private py = 1.3;
  private pz = -18;
  private pYaw = Math.PI;
  private pVy = 0;
  private onGround = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private isSwimming = false;
  private isCrouching = false;
  private isResting = false;
  private landingCompress = 0;
  private prevOnGround = true;
  private turnLean = 0;
  private prevPYaw = Math.PI;
  private walkPhase = 0;
  private activeVehicle: VehicleEntity | null = null;

  // Camera
  private camYaw = Math.PI;
  private camPitch = 0.24;
  private camPos = new THREE.Vector3(115, 22, 22);
  private camLook = new THREE.Vector3(80, 6, -20);
  private cameraShake = 0;
  private hitstopTimer = 0;
  private cameraMode: 'chase' | 'cockpit' = 'chase';
  private glbCache: Partial<Record<PackagedModelKey, LoadedGlbEntry>> = {};

  // World entities
  private vehicles: VehicleEntity[] = [];
  private peds: PedEntity[] = [];
  private policeChopper: VehicleEntity | null = null;
  private particles: Particle[] = [];
  private fireballs: Particle[] = [];
  private tracers: TracerFX[] = [];
  private rockets: RocketEntity[] = [];
  private skidMeshes: THREE.Mesh[] = [];
  private skidCursor = 0;
  private skidGeo: THREE.PlaneGeometry | null = null;
  private skidMat: THREE.MeshBasicMaterial | null = null;
  private skidTimer = 0;

  // v1.1 Shared dynamic lights (replaces ~48 per-car lights for massive XR FPS boost)
  private sharedHeadlight: THREE.SpotLight | null = null;
  private sharedCopRed: THREE.PointLight | null = null;
  private sharedCopBlue: THREE.PointLight | null = null;

  // v1.1 Pooled sand footprints, off-road tire tracks & expanding water ripples
  private footprints: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];
  private fpCursor = 0;
  private fpGeo: THREE.PlaneGeometry | null = null;
  private fpMat: THREE.MeshBasicMaterial | null = null;
  private fpTimer = 0;
  private fpSide = 1;

  private sandTracks: THREE.Mesh[] = [];
  private sandTrackCursor = 0;
  private sandTrackMat: THREE.MeshBasicMaterial | null = null;

  private ripples: { mesh: THREE.Mesh; life: number; maxLife: number; scaleMax: number }[] = [];
  private rippleCursor = 0;
  private rippleGeo: THREE.PlaneGeometry | null = null;
  private rippleMat: THREE.MeshBasicMaterial | null = null;
  private rippleTimer = 0;

  // v1.1 Adaptive auto-quality governor
  private autoGovTimer = 0;
  private autoBloomDisabled = false;
  private streamTick = 0;
  private wetBlend = 0;
  private cutsceneElapsed = 0;
  private cutsceneShot = 0;
  private cashDropMesh!: THREE.Mesh;
  private cashDropActive = false;
  private cashDropPos = { x: 0, z: 0 };

  // Weapons & Ragdoll Combat State
  private weaponId: WeaponId = 'rifle';
  private weaponStats: Record<WeaponId, { mag: number; reserve: number }> = {
    unarmed: { mag: 0, reserve: 0 },
    pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.reserveMax },
    smg: { mag: WEAPONS.smg.magSize, reserve: WEAPONS.smg.reserveMax },
    shotgun: { mag: WEAPONS.shotgun.magSize, reserve: WEAPONS.shotgun.reserveMax },
    rifle: { mag: WEAPONS.rifle.magSize, reserve: WEAPONS.rifle.reserveMax },
    sniper: { mag: WEAPONS.sniper.magSize, reserve: WEAPONS.sniper.reserveMax },
    rpg: { mag: WEAPONS.rpg.magSize, reserve: WEAPONS.rpg.reserveMax },
  };
  private fireCooldown = 0;
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private recoilKick = 0;
  private hitMarkerTimer = 0;
  private killCount = 0;
  private isAiming = false;
  private playerRagdollTimer = 0;
  private playerRagVx = 0;
  private playerRagVy = 0;
  private playerRagVz = 0;
  private playerRagRotX = 0;
  private playerRagRotZ = 0;
  private pointerDownPos = { x: 0, y: 0 };
  private pointerMovedDist = 0;

  // Mission / Story state
  private completedMissions: string[] = [];
  private storyChoices: Record<string, string> = {};
  private activeMission: MissionDef | null = null;
  private missionTimer: number | null = null;
  private dialogueQueue: DialogueLine[] = [];
  private currentDialogue: DialogueLine | null = null;
  private dialogueTimer = 0;
  private pendingChoice: HudSnapshot['pendingChoice'] = null;
  private banner: HudSnapshot['banner'] = null;
  private bannerTimer = 0;
  private saveToast: string | null = null;
  private saveToastTimer = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private justPressed: Record<string, boolean> = {};
  private mobileInput: MobileInputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    crouch: false,
    gas: false,
    brake: false,
    steerLeft: false,
    steerRight: false,
    fire: false,
    aim: false,
  };
  private isDraggingCam = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activePointerId: number | null = null;
  private hasController = false;
  private controllerName = '';
  private controllerRightStick = { x: 0, y: 0 };
  private gpPrevButtons: boolean[] = [];
  private gpWeaponWheelActive = false;
  private onWeaponWheelChange?: (open: boolean) => void;
  private travelLabel: string | null = null;
  private indicatorBlinkTimer = 0;
  private nextVehId = 1;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.initRenderer();
    this.initScene();
    this.bindEvents();
    this.emitHud();

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private initRenderer(): void {
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.currentResScale = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(this.currentResScale);

    this.container.appendChild(this.renderer.domElement);
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#7db4d8');
    this.scene.fog = new THREE.FogExp2('#e4b98d', 0.00145);

    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.4, 2100);

    // Custom coastal sunset PMREM reflections for cars, skyscrapers, ocean & aviators
    this.envRT = this.buildCoastalEnvironment();
    this.scene.environment = this.envRT.texture;

    this.textures = createProceduralTextures(this.renderer);
    this.world = buildCoastalWorld(this.scene, this.textures, this.isSoftwareGl);

    // Player character rig
    this.playerRig = buildCharacterModel(
      this.protagonist,
      this.characterStyles[this.protagonist],
      this.textures.contactShadow,
    );
    this.py = surfaceHeightAt(this.px, this.pz);
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerRig.group);

    // Spawn parked hero vehicles, boats, helicopters
    PARKED_VEHICLES.forEach((sp) => {
      const rig = buildVehicleModel(
        sp.kind,
        { paint: sp.paint ?? '#f97316', wheels: '#d1d5db' },
        this.textures.contactShadow,
      );
      const y = sp.kind === 'boat' ? WATER_Y - 0.1 : surfaceHeightAt(sp.x, sp.z);
      rig.group.position.set(sp.x, y, sp.z);
      rig.group.rotation.y = sp.yaw;
      this.scene.add(rig.group);
      this.vehicles.push({
        id: this.nextVehId++,
        kind: sp.kind,
        rig,
        x: sp.x,
        y,
        z: sp.z,
        yaw: sp.yaw,
        speed: 0,
        vy: 0,
        steer: 0,
        health: VEHICLE_SPECS[sp.kind].health,
        maxHealth: VEHICLE_SPECS[sp.kind].health,
        pitch: 0,
        roll: 0,
        deformation: 0,
        headlights: false,
        indicator: 'off',
        isPolice: sp.kind === 'police',
      });
    });

    // Spawn Traffic AI vehicles
    const civColors = ['#e2e8f0', '#64748b', '#0284c7', '#dc2626', '#15803d', '#eab308', '#f8fafc', '#334155'];
    const civKinds: VehicleKind[] = ['sports', 'suv', 'truck', 'suv', 'police'];
    for (let i = 0; i < 16; i++) {
      const routeIdx = i % TRAFFIC_ROUTES.length;
      const route = TRAFFIC_ROUTES[routeIdx];
      const ptIdx = i % route.points.length;
      const pt = route.points[ptIdx];
      const next = route.points[(ptIdx + 1) % route.points.length];
      const yaw = Math.atan2(next[0] - pt[0], next[1] - pt[1]);
      const kind = civKinds[i % civKinds.length];
      const isPol = kind === 'police';
      const rig = buildVehicleModel(
        kind,
        { paint: isPol ? '#0f172a' : civColors[i % civColors.length], wheels: '#cbd5e1' },
        this.textures.contactShadow,
      );
      const vx = pt[0] + (Math.cos(yaw) * 3.2);
      const vz = pt[1] - (Math.sin(yaw) * 3.2);
      const vy = surfaceHeightAt(vx, vz);
      rig.group.position.set(vx, vy, vz);
      rig.group.rotation.y = yaw;
      this.scene.add(rig.group);
      this.vehicles.push({
        id: this.nextVehId++,
        kind,
        rig,
        x: vx,
        y: vy,
        z: vz,
        yaw,
        speed: 0,
        vy: 0,
        steer: 0,
        health: VEHICLE_SPECS[kind].health,
        maxHealth: VEHICLE_SPECS[kind].health,
        pitch: 0,
        roll: 0,
        deformation: 0,
        headlights: false,
        indicator: 'off',
        isTraffic: !isPol,
        isPolice: isPol,
        routeIdx,
        routePt: (ptIdx + 1) % route.points.length,
        speedTarget: isPol ? 15 : 10 + (i % 4) * 2.2,
      });
    }

    // Spawn Police Helicopter (orbits lazily when wantedLevel >= 3)
    const chRig = buildVehicleModel('helicopter', { paint: '#0f172a', wheels: '#94a3b8' }, this.textures.contactShadow);
    chRig.group.visible = false;
    this.scene.add(chRig.group);
    this.policeChopper = {
      id: this.nextVehId++,
      kind: 'helicopter',
      rig: chRig,
      x: 0,
      y: 48,
      z: -100,
      yaw: 0,
      speed: 0,
      vy: 0,
      steer: 0,
      health: 220,
      maxHealth: 220,
      pitch: 0,
      roll: 0,
      deformation: 0,
      headlights: true,
      indicator: 'off',
      isPoliceChopper: true,
    };

    // Spawn Pedestrians along coastal sidewalks
    const pedJackets = ['#fb7185', '#38bdf8', '#facc15', '#a78bfa', '#34d399', '#f97316', '#e2e8f0'];
    const pedPants = ['#1e293b', '#334155', '#475569', '#292524'];
    const pedSkins = ['#d6a682', '#b9835b', '#8d5d3d', '#e8c4a6'];
    for (let i = 0; i < 20; i++) {
      const style: CharacterStyle = {
        jacket: pedJackets[i % pedJackets.length],
        pants: pedPants[i % pedPants.length],
        hair: i % 2 === 0 ? '#1f1612' : '#4a3525',
        hairStyle: i % 3 === 0 ? 'ponytail' : 'short',
        glasses: i % 4 === 0,
      };
      const rig = buildCharacterModel('ped', style, this.textures.contactShadow, pedSkins[i % pedSkins.length]);
      const axis: 'x' | 'z' = i % 3 === 0 ? 'x' : 'z';
      const px = axis === 'z' ? (i % 2 === 0 ? 102 : 49) : -120 + (i * 19) % 190;
      const pz = axis === 'z' ? -150 + (i * 21) % 270 : (i % 2 === 0 ? 11 : -71);
      const py = surfaceHeightAt(px, pz);
      rig.group.position.set(px, py, pz);
      this.scene.add(rig.group);
      this.peds.push({
        rig,
        x: px,
        y: py,
        z: pz,
        yaw: axis === 'z' ? 0 : Math.PI / 2,
        speed: 1.8 + (i % 4) * 0.35,
        dir: i % 2 === 0 ? 1 : -1,
        axis,
        minCoord: axis === 'z' ? -170 : -150,
        maxCoord: axis === 'z' ? 120 : 100,
        phase: i * 0.9,
        fleeTimer: 0,
        hp: 100,
        ragdoll: false,
        ragVx: 0,
        ragVy: 0,
        ragVz: 0,
        ragSpinX: 0,
        ragSpinZ: 0,
        ragRotX: 0,
        ragRotZ: 0,
        ragTimer: 0,
        homeX: px,
        homeZ: pz,
      });
    }

    // Equip starting 3D weapon mesh
    this.syncEquippedWeaponMesh();

    // Hydrate real bundled CC0 / CC-BY GLB vehicles & skeletal animated pedestrians asynchronously
    void this.hydratePackagedGlbActors();

    // Pooled Spark & Smoke Particles (36 reusable sprites)
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.SpriteMaterial({
        map: i < 20 ? this.textures.spark : this.textures.smoke,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.particles.push({ mesh: sprite, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale0: 0.4, scale1: 1.6 });
    }

    // Pooled Explosion Fireball Sprites (16 reusable sprites)
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.fireball,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.fireballs.push({ mesh: sprite, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, scale0: 1.5, scale1: 8.5 });
    }

    // Pooled Bullet Tracer Lines (14 reusable lines)
    for (let i = 0; i < 14; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const mat = new THREE.LineBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.9 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracers.push({ line, life: 0, maxLife: 0.085 });
    }

    // Ambient Random Cash Briefcase Drop
    this.cashDropMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.75, 0.38),
      new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 0.65, roughness: 0.35 }),
    );
    this.cashDropMesh.visible = false;
    this.scene.add(this.cashDropMesh);
    this.spawnCashDrop();

    // Pooled Tire Skid Mark Decals (48 reusable ground-aligned quads)
    this.skidGeo = new THREE.PlaneGeometry(0.42, 1.55);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      map: this.textures.skidMark,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidMeshes.push(m);
    }

    // v1.1 Shared active-vehicle headlight SpotLight + 1 shared police strobe pair
    this.sharedHeadlight = new THREE.SpotLight('#fff1c7', 0, 56, Math.PI / 5.2, 0.52, 1.35);
    this.scene.add(this.sharedHeadlight);
    this.scene.add(this.sharedHeadlight.target);

    this.sharedCopRed = new THREE.PointLight('#ff3b30', 0, 22);
    this.sharedCopBlue = new THREE.PointLight('#3b82f6', 0, 22);
    this.scene.add(this.sharedCopRed, this.sharedCopBlue);

    // v1.1 Pooled Sand Footprints (36 reusable quads)
    this.fpGeo = new THREE.PlaneGeometry(0.28, 0.44);
    this.fpGeo.rotateX(-Math.PI / 2);
    this.fpMat = new THREE.MeshBasicMaterial({
      map: this.textures.footprint,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(this.fpGeo, this.fpMat);
      m.visible = false;
      this.scene.add(m);
      this.footprints.push({ mesh: m, life: 0, maxLife: 12 });
    }

    // v1.1 Pooled Sand/Mud Tire Tracks (48 reusable quads)
    this.sandTrackMat = new THREE.MeshBasicMaterial({
      map: this.textures.tireTrackSand,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.sandTrackMat);
      m.visible = false;
      this.scene.add(m);
      this.sandTracks.push(m);
    }

    // v1.1 Pooled Expanding Water Ripples (18 reusable rings)
    this.rippleGeo = new THREE.PlaneGeometry(1.0, 1.0);
    this.rippleGeo.rotateX(-Math.PI / 2);
    this.rippleMat = new THREE.MeshBasicMaterial({
      map: this.textures.waterRipple,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(this.rippleGeo, this.rippleMat.clone());
      m.visible = false;
      this.scene.add(m);
      this.ripples.push({ mesh: m, life: 0, maxLife: 1.4, scaleMax: 3.8 });
    }

    // Update sky/sun to golden hour immediately
    this.updateAtmosphere(0);

    // Real-GPU selective HDR bloom post-processing (High preset only on XR for crisp 30–60 FPS!)
    if (!this.isSoftwareGl) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.currentResScale);
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.42, 0.88);
      this.bloomPass.enabled = this.settings.graphicsPreset === 'high';
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildCoastalEnvironment(): THREE.WebGLRenderTarget {
    const envScene = new THREE.Scene();

    // Gradient sky + turquoise ocean ground bounce dome
    const domeGeo = new THREE.SphereGeometry(24, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: new THREE.Color('#184e90') },
        uSky: { value: new THREE.Color('#6db2df') },
        uHorizon: { value: new THREE.Color('#ffac63') },
        uOcean: { value: new THREE.Color('#0f546e') },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uSky;
        uniform vec3 uHorizon;
        uniform vec3 uOcean;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, mix(uSky, uZenith, smoothstep(0.18, 0.85, h)), smoothstep(0.0, 0.28, h))
            : mix(uHorizon * 0.72, uOcean, smoothstep(0.0, -0.35, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    // HDR specular softboxes so clearcoat cars, chrome rims & glass skyscrapers gleam
    const sunPanelGeo = new THREE.SphereGeometry(2.6, 12, 10);
    const sunPanelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 3.3, 1.9) });
    const sunPanel = new THREE.Mesh(sunPanelGeo, sunPanelMat);
    sunPanel.position.set(14, 7.5, -13);
    envScene.add(sunPanel);

    const fillGeo = new THREE.PlaneGeometry(14, 6);
    const fillMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.65, 2.2), side: THREE.DoubleSide });
    const fillPanel = new THREE.Mesh(fillGeo, fillMat);
    fillPanel.position.set(-14, 10, 12);
    fillPanel.lookAt(0, 0, 0);
    envScene.add(fillPanel);

    const neonGeo = new THREE.PlaneGeometry(16, 1.6);
    const neonMatPink = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.8, 1.6), side: THREE.DoubleSide });
    const neonPink = new THREE.Mesh(neonGeo, neonMatPink);
    neonPink.position.set(0, 1.6, -18);
    envScene.add(neonPink);

    const neonMatCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.0, 2.4), side: THREE.DoubleSide });
    const neonCyan = new THREE.Mesh(neonGeo, neonMatCyan);
    neonCyan.position.set(18, 1.4, 0);
    neonCyan.rotation.y = Math.PI / 2;
    envScene.add(neonCyan);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromScene(envScene, 0.02);

    // Clean up temporary bake resources
    domeGeo.dispose();
    domeMat.dispose();
    sunPanelGeo.dispose();
    sunPanelMat.dispose();
    fillGeo.dispose();
    fillMat.dispose();
    neonGeo.dispose();
    neonMatPink.dispose();
    neonMatCyan.dispose();
    pmrem.dispose();
    return rt;
  }

  private placeSkidMark(x: number, y: number, z: number, yaw: number): void {
    if (this.skidMeshes.length === 0) return;
    const m = this.skidMeshes[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidMeshes.length;
    m.position.set(x, y + 0.045, z);
    m.rotation.y = yaw;
    m.visible = true;
  }

  private placeSandTrack(x: number, y: number, z: number, yaw: number): void {
    if (this.sandTracks.length === 0) return;
    const m = this.sandTracks[this.sandTrackCursor];
    this.sandTrackCursor = (this.sandTrackCursor + 1) % this.sandTracks.length;
    m.position.set(x, y + 0.045, z);
    m.rotation.y = yaw;
    m.visible = true;
  }

  private placeFootprint(x: number, y: number, z: number, yaw: number): void {
    if (this.footprints.length === 0) return;
    const fp = this.footprints[this.fpCursor];
    this.fpCursor = (this.fpCursor + 1) % this.footprints.length;
    const sideX = Math.cos(yaw) * 0.16 * this.fpSide;
    const sideZ = -Math.sin(yaw) * 0.16 * this.fpSide;
    this.fpSide *= -1;
    fp.mesh.position.set(x + sideX, y + 0.05, z + sideZ);
    fp.mesh.rotation.y = yaw;
    fp.mesh.visible = true;
    fp.life = fp.maxLife;
  }

  private spawnWaterRipple(x: number, z: number, scaleMax = 3.8): void {
    if (this.ripples.length === 0) return;
    const r = this.ripples[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % this.ripples.length;
    const storm = this.weather === 'storm' ? 1 : this.weather === 'rain' ? 0.5 : 0;
    const wy = waveHeightAt(x, z, this.elapsed, storm) + 0.06;
    r.mesh.position.set(x, wy, z);
    r.mesh.scale.setScalar(0.5);
    r.mesh.visible = true;
    r.life = r.maxLife;
    r.scaleMax = scaleMax;
  }

  private spawnCashDrop(): void {
    const spots: [number, number][] = [
      [118, -45],
      [-55, -95],
      [62, 145],
      [-172, -62],
      [338, 12],
      [14, -278],
    ];
    const pick = spots[Math.floor(Math.random() * spots.length)];
    this.cashDropPos = { x: pick[0], z: pick[1] };
    this.cashDropMesh.position.set(pick[0], surfaceHeightAt(pick[0], pick[1]) + 1.2, pick[1]);
    this.cashDropMesh.visible = true;
    this.cashDropActive = true;
  }

  private emitParticles(x: number, y: number, z: number, kind: 'spark' | 'smoke', count: number): void {
    let spawned = 0;
    const start = kind === 'spark' ? 0 : 20;
    const end = kind === 'spark' ? 20 : 36;
    for (let i = start; i < end && spawned < count; i++) {
      const p = this.particles[i];
      if (p.life > 0) continue;
      p.life = kind === 'spark' ? 0.32 + Math.random() * 0.25 : 0.9 + Math.random() * 0.5;
      p.maxLife = p.life;
      p.vx = (Math.random() - 0.5) * (kind === 'spark' ? 12 : 2.5);
      p.vy = kind === 'spark' ? 3 + Math.random() * 5 : 2 + Math.random() * 2.5;
      p.vz = (Math.random() - 0.5) * (kind === 'spark' ? 12 : 2.5);
      p.scale0 = kind === 'spark' ? 0.45 : 0.9;
      p.scale1 = kind === 'spark' ? 0.1 : 3.1;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(p.scale0);
      p.mesh.material.opacity = 1;
      p.mesh.visible = true;
      spawned++;
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('gamepadconnected', this.handleGamepadChange);
    window.addEventListener('gamepaddisconnected', this.handleGamepadChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloomPass?.setSize(w, h);
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleContextRestored = (): void => {
    this.renderer.setPixelRatio(this.currentResScale);
  };

  private handleGamepadChange = (): void => {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const active = Array.from(pads).find((p) => Boolean(p)) ?? null;
    this.hasController = Boolean(active);
    this.controllerName = active?.id ?? '';
    this.emitHud();
  };

  public setWeaponWheelCallback(cb: (open: boolean) => void): void {
    this.onWeaponWheelChange = cb;
  }

  public setWeaponWheelOpen(open: boolean): void {
    this.gpWeaponWheelActive = open;
  }

  private handleBlur = (): void => {
    this.keys = {};
    this.justPressed = {};
    this.isDraggingCam = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.audio.unlock();
    if (!this.keys[e.code]) {
      this.justPressed[e.code] = true;
    }
    this.keys[e.code] = true;

    if (this.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyM') {
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused') this.setMode('playing');
      else if (this.mode === 'cutscene') this.skipCutscene();
    }
    if (this.mode === 'playing') {
      if (e.code === 'KeyE') this.triggerInteract();
      if (e.code === 'KeyF') this.triggerFire();
      if (e.code === 'KeyH') this.triggerHorn();
      if (e.code === 'KeyL') this.toggleHeadlights();
      if (e.code === 'KeyR') this.reloadWeapon();
      if (e.code === 'KeyZ') this.toggleIndicator('left');
      if (e.code === 'KeyX') this.toggleIndicator('right');
      if (e.code === 'KeyG') this.cycleRadio();
      if (e.code === 'Digit1') this.selectWeapon('unarmed');
      if (e.code === 'Digit2') this.selectWeapon('pistol');
      if (e.code === 'Digit3') this.selectWeapon('smg');
      if (e.code === 'Digit4') this.selectWeapon('shotgun');
      if (e.code === 'Digit5') this.selectWeapon('rifle');
      if (e.code === 'Digit6') this.selectWeapon('sniper');
      if (e.code === 'Digit7') this.selectWeapon('rpg');
      if (e.code === 'KeyV') this.toggleCameraMode();
      if (e.code === 'KeyC') this.isCrouching = !this.isCrouching;
      if (e.code === 'Space') this.jumpBufferTimer = 0.16;
    } else if (this.mode === 'cutscene' && (e.code === 'Space' || e.code === 'Enter')) {
      this.skipCutscene();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    if (e.button === 2) {
      this.isAiming = !this.isAiming;
      this.emitHud();
      return;
    }
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.isDraggingCam = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.pointerMovedDist = 0;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingCam || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.pointerMovedDist += Math.hypot(dx, dy);
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = (this.isAiming ? 0.0028 * this.settings.aimSensitivity : 0.0046) * this.settings.cameraSensitivity;
    this.camYaw -= dx * sens;
    const inv = this.settings.invertY ? -1 : 1;
    this.camPitch = Math.max(-0.34, Math.min(0.88, this.camPitch + dy * sens * inv));
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.activePointerId) {
      // Quick tap without dragging fires current weapon when on foot!
      if (this.mode === 'playing' && !this.activeVehicle && this.pointerMovedDist < 7 && e.button === 0) {
        this.triggerFire();
      }
      this.isDraggingCam = false;
      this.activePointerId = null;
    }
  };

  // --- PUBLIC ACTIONS FOR UI ---

  public startGame(selectedProtagonist?: ProtagonistId): void {
    this.audio.unlock();
    this.audio.playChime('ui');
    if (selectedProtagonist && selectedProtagonist !== this.protagonist) {
      this.switchProtagonist(selectedProtagonist, false);
    }
    this.mode = 'playing';
    this.showBanner('Solaris Coast', 'Sunset Deco Strip', '#f59e0b');
    // Start Mission 1 intro if none completed yet
    if (this.completedMissions.length === 0 && !this.activeMission) {
      this.startMission(MISSIONS[0].id);
    }
    this.emitHud();
  }

  public setMode(next: GameMode): void {
    this.mode = next;
    this.audio.playChime('ui');
    this.emitHud();
  }

  public setMobileInput(partial: Partial<MobileInputState>): void {
    this.mobileInput = { ...this.mobileInput, ...partial };
  }

  public dragCamera(dx: number, dy: number): void {
    const sens = 0.005 * this.settings.cameraSensitivity;
    this.camYaw -= dx * sens;
    this.camPitch = Math.max(-0.18, Math.min(0.88, this.camPitch + dy * sens));
  }

  public triggerJump(): void {
    this.audio.unlock();
    this.jumpBufferTimer = 0.16;
  }

  public triggerCrouch(): void {
    this.isCrouching = !this.isCrouching;
  }

  public triggerInteract(): void {
    this.audio.unlock();
    if (this.mode !== 'playing') return;

    // 1. If in vehicle, exit vehicle safely to the left side
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const sideX = v.x + Math.cos(v.yaw) * -2.6;
      const sideZ = v.z - Math.sin(v.yaw) * -2.6;
      this.px = sideX;
      this.pz = sideZ;
      this.py = Math.max(WATER_Y - 0.5, surfaceHeightAt(sideX, sideZ));
      this.pYaw = v.yaw;
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      v.speed *= 0.25;
      if (v.rig.headlightBeam) v.rig.headlightBeam.intensity = 0;
      this.activeVehicle = null;
      this.audio.playChime('ui');
      this.emitHud();
      return;
    }

    // 2. Enter nearest vehicle within 6.2m
    let nearest: VehicleEntity | null = null;
    let bestD = 6.2;
    for (const v of this.vehicles) {
      if (v.isPoliceChopper) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestD) {
        bestD = d;
        nearest = v;
      }
    }
    if (nearest) {
      this.activeVehicle = nearest;
      this.playerRig.group.visible = false;
      this.camYaw = nearest.yaw + Math.PI;
      if (!this.ownedVehicles.includes(nearest.kind)) {
        this.ownedVehicles.push(nearest.kind);
      }
      if (nearest.isPolice) {
        this.raiseWanted(2);
      }
      this.audio.playChime('ui');
      this.showBanner(VEHICLE_SPECS[nearest.kind].name, nearest.kind === 'helicopter' ? 'Space Climb · C Descend' : nearest.kind === 'boat' ? 'Coastal Vessel' : 'Driving', '#f59e0b');
      this.emitHud();
      return;
    }

    // 3. Otherwise trigger nearby interactive zone
    const zone = this.findActiveZone();
    if (zone) {
      this.useZone(zone);
    }
  }

  private useZone(zone: InteractiveZone): void {
    if (zone.kind === 'diner' || zone.kind === 'nightclub') {
      this.health = 100;
      this.armor = 100;
      this.cash = Math.max(0, this.cash - 50);
      this.audio.playChime('cash');
      this.showBanner(zone.label, 'Health & Armor Restored', zone.color);
    } else if (zone.kind === 'house') {
      this.wantedLevel = 0;
      this.wantedHeat = 0;
      this.bustProgress = 0;
      this.policeState = 'clear';
      this.arrestWarning = null;
      this.health = 100;
      this.armor = 100;
      this.stamina = 100;
      this.isResting = true;
      this.restockAllWeapons();
      this.saveGame('auto', 'Auto Save');
      this.audio.playChime('mission');
      this.showBanner("Lucas's Home · Casa Solis", 'Rested, Healed, Saved & Armory Full', '#f59e0b');
      window.setTimeout(() => { this.isResting = false; }, 1600);
    } else if (zone.kind === 'safehouse') {
      this.wantedLevel = 0;
      this.wantedHeat = 0;
      this.bustProgress = 0;
      this.policeState = 'clear';
      this.arrestWarning = null;
      this.health = 100;
      this.armor = 100;
      this.stamina = 100;
      this.isResting = true;
      this.restockAllWeapons();
      this.saveGame('auto', 'Auto Save');
      this.audio.playChime('mission');
      this.showBanner("Maya's Home · Marina Villa", 'Rested, Healed, Saved & Armory Full', zone.color);
      window.setTimeout(() => { this.isResting = false; }, 1600);
    } else if (zone.kind === 'garage' || zone.kind === 'gas') {
      if (this.activeVehicle) {
        this.activeVehicle.health = this.activeVehicle.maxHealth;
        this.activeVehicle.deformation = 0;
        this.activeVehicle.damageZones = { front: 0, rear: 0, left: 0, right: 0, windows: 0 };
        this.activeVehicle.rig.bodyGroup.scale.set(1, 1, 1);
      }
      this.audio.playChime('cash');
      this.showBanner(zone.label, 'Repair & Customize Ready', zone.color);
      this.setMode('paused');
    } else if (zone.kind === 'boutique') {
      this.audio.playChime('ui');
      this.setMode('paused');
    } else if (zone.kind === 'marina') {
      this.spawnPersonalVehicle('boat', 242, 84, -Math.PI / 2);
      this.showBanner('Marina Boat Dock', 'KeyRunner Launched', '#06b6d4');
    } else if (zone.kind === 'helipad') {
      this.spawnPersonalVehicle('helicopter', zone.x, zone.z, Math.PI);
      this.showBanner(zone.label, 'SkyHawk Ready on Pad', '#eab308');
    }
  }

  public selectWeapon(id: WeaponId): void {
    this.weaponId = id;
    this.reloadTimer = 0;
    this.syncEquippedWeaponMesh();
    this.audio.playChime('ui');
    this.emitHud();
  }

  public cycleWeapon(dir = 1): void {
    const idx = WEAPON_ORDER.indexOf(this.weaponId);
    const next = WEAPON_ORDER[(idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length];
    this.selectWeapon(next);
  }

  public restockAllWeapons(): void {
    for (const id of WEAPON_ORDER) {
      this.weaponStats[id].mag = WEAPONS[id].magSize;
      this.weaponStats[id].reserve = WEAPONS[id].reserveMax;
    }
    this.reloadTimer = 0;
    this.emitHud();
  }

  public reloadWeapon(): void {
    const spec = WEAPONS[this.weaponId];
    const st = this.weaponStats[this.weaponId];
    if (spec.magSize <= 0 || this.reloadTimer > 0 || st.mag >= spec.magSize || st.reserve <= 0) return;
    this.reloadTimer = spec.reloadTime;
    this.audio.playReload();
    this.emitHud();
  }

  public toggleAim(): void {
    this.isAiming = !this.isAiming;
    this.emitHud();
  }

  private syncEquippedWeaponMesh(): void {
    const meshes = this.playerRig.weaponMeshes;
    (Object.keys(meshes) as WeaponId[]).forEach((k) => {
      const m = meshes[k];
      if (m) m.visible = k === this.weaponId;
    });
  }

  public triggerFire(): void {
    if (this.mode !== 'playing' || this.activeVehicle || this.playerRagdollTimer > 0) return;
    if (this.fireCooldown > 0 || this.reloadTimer > 0) return;
    const spec = WEAPONS[this.weaponId];
    const st = this.weaponStats[this.weaponId];

    if (spec.magSize > 0) {
      if (st.mag <= 0) {
        this.reloadWeapon();
        return;
      }
      st.mag -= 1;
      if (st.mag === 0 && st.reserve > 0) {
        this.reloadTimer = spec.reloadTime;
        this.audio.playReload();
      }
    }

    this.fireCooldown = spec.fireRate;
    this.recoilKick = spec.id === 'rpg' ? 0.35 : spec.id === 'shotgun' ? 0.25 : spec.id === 'sniper' ? 0.28 : 0.08;
    this.cameraShake = Math.min(0.6, this.cameraShake + (spec.explosive ? 0.38 : spec.id === 'shotgun' || spec.id === 'sniper' ? 0.18 : 0.05));
    this.audio.playGunshot(spec.id);

    // Face character toward camera look direction immediately when shooting
    const aimYaw = this.camYaw + Math.PI;
    this.pYaw = aimYaw;
    this.playerRig.group.rotation.y = this.pYaw;

    // Direction vector from camera forward + pitch
    const dirX = -Math.sin(this.camYaw) * Math.cos(this.camPitch);
    const dirY = -Math.sin(this.camPitch);
    const dirZ = -Math.cos(this.camYaw) * Math.cos(this.camPitch);

    const originX = this.px + Math.sin(this.pYaw) * 0.65;
    const originY = this.py + 1.48;
    const originZ = this.pz + Math.cos(this.pYaw) * 0.65;

    if (spec.id !== 'unarmed') {
      this.muzzleFlashTimer = 0.055;
      this.playerRig.muzzleFlash.visible = true;
      this.playerRig.muzzleFlash.position.set(0, 0.06, spec.id === 'rpg' ? 0.95 : spec.id === 'sniper' ? 1.15 : 0.62);
    }

    if (spec.explosive) {
      // Launch visible RPG rocket projectile with fiery trail!
      const rg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8),
        new THREE.MeshStandardMaterial({ color: '#7f1d1d', metalness: 0.5, roughness: 0.35 }),
      );
      body.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.28, 8),
        new THREE.MeshBasicMaterial({ color: '#fde047' }),
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.52;
      rg.add(body, tip);
      rg.position.set(originX, originY, originZ);
      rg.lookAt(originX + dirX * 10, originY + dirY * 10, originZ + dirZ * 10);
      this.scene.add(rg);
      this.rockets.push({
        mesh: rg,
        x: originX,
        y: originY,
        z: originZ,
        vx: dirX * 68,
        vy: dirY * 68,
        vz: dirZ * 68,
        life: 3.5,
      });
      this.raiseWanted(1);
      return;
    }

    // Scare nearby pedestrians
    for (const p of this.peds) {
      if (!p.ragdoll && Math.hypot(p.x - this.px, p.z - this.pz) < 34) {
        p.fleeTimer = 8;
      }
    }

    // Fire hitscan pellets (works cleanly for fists, pistol, SMG, shotgun, rifle, sniper)
    let scoredHit = false;
    for (let pel = 0; pel < spec.pellets; pel++) {
      const sdx = dirX + (Math.random() - 0.5) * spec.spread;
      const sdy = dirY + (Math.random() - 0.5) * spec.spread * 0.6;
      const sdz = dirZ + (Math.random() - 0.5) * spec.spread;
      const len = Math.max(0.001, Math.hypot(sdx, sdy, sdz));
      const nx = sdx / len;
      const ny = sdy / len;
      const nz = sdz / len;

      let bestT = spec.range;
      let hitPed: PedEntity | null = null;
      let hitVeh: VehicleEntity | null = null;

      // Test pedestrians
      for (const p of this.peds) {
        const vx = p.x - originX;
        const vy = p.y + 1.0 - originY;
        const vz = p.z - originZ;
        const proj = vx * nx + vy * ny + vz * nz;
        if (proj < 0 || proj > bestT) continue;
        const cx = vx - nx * proj;
        const cy = vy - ny * proj;
        const cz = vz - nz * proj;
        if (cx * cx + cz * cz < 0.85 * 0.85 && Math.abs(cy) < 1.25) {
          bestT = proj;
          hitPed = p;
          hitVeh = null;
        }
      }

      // Test vehicles
      for (const v of this.vehicles) {
        if (v.isPoliceChopper && !v.rig.group.visible) continue;
        const vx = v.x - originX;
        const vy = v.y + 0.9 - originY;
        const vz = v.z - originZ;
        const proj = vx * nx + vy * ny + vz * nz;
        if (proj < 0 || proj > bestT) continue;
        const cx = vx - nx * proj;
        const cy = vy - ny * proj;
        const cz = vz - nz * proj;
        const r = VEHICLE_SPECS[v.kind].width * 0.92;
        if (cx * cx + cz * cz < r * r && Math.abs(cy) < 1.65) {
          bestT = proj;
          hitVeh = v;
          hitPed = null;
        }
      }

      const endX = originX + nx * bestT;
      const endY = Math.max(WATER_Y, originY + ny * bestT);
      const endZ = originZ + nz * bestT;

      if (spec.id !== 'unarmed') {
        this.spawnTracer(originX, originY, originZ, endX, endY, endZ);
      }

      if (hitPed) {
        scoredHit = true;
        this.damagePed(hitPed, spec.damage, nx * spec.knockback, nz * spec.knockback, 5.2 + Math.random() * 2.5);
        this.emitParticles(endX, endY, endZ, 'spark', 3);
      } else if (hitVeh) {
        scoredHit = true;
        hitVeh.health -= spec.damage * 0.55;
        hitVeh.deformation = Math.min(1, hitVeh.deformation + 0.08);
        this.emitParticles(endX, endY, endZ, 'spark', 4);
        if (hitVeh.isPolice) this.raiseWanted(1);
        if (hitVeh.health <= 0 && !hitVeh.isPoliceChopper) {
          this.triggerExplosion(hitVeh.x, hitVeh.y + 0.8, hitVeh.z, 11);
          hitVeh.health = hitVeh.maxHealth;
          hitVeh.deformation = 0.85;
        }
      }
    }

    if (scoredHit) {
      this.hitMarkerTimer = 0.14;
      this.raiseWanted(spec.id === 'unarmed' ? 0 : 1);
    }
    this.emitHud();
  }

  private damagePed(p: PedEntity, dmg: number, impX: number, impZ: number, lift: number): void {
    p.hp -= dmg;
    p.ragdoll = true;
    p.ragVx = impX;
    p.ragVy = lift;
    p.ragVz = impZ;
    p.ragSpinX = (Math.random() - 0.5) * 14;
    p.ragSpinZ = (Math.random() - 0.5) * 14;
    p.ragTimer = p.hp <= 0 ? 4.8 : 2.8;
    p.fleeTimer = 10;
    if (p.hp <= 0) {
      this.killCount += 1;
      this.cash += 35;
    }
  }

  private triggerExplosion(x: number, y: number, z: number, radius: number): void {
    this.audio.playExplosion();
    this.cameraShake = Math.min(1.3, this.cameraShake + 0.95);
    this.hitstopTimer = 0.04;

    // Fireball burst sprites
    for (let i = 0; i < this.fireballs.length; i++) {
      const f = this.fireballs[i];
      if (f.life > 0) continue;
      f.life = 0.45 + Math.random() * 0.35;
      f.maxLife = f.life;
      f.vx = (Math.random() - 0.5) * 6;
      f.vy = 2.5 + Math.random() * 6;
      f.vz = (Math.random() - 0.5) * 6;
      f.scale0 = 2.2;
      f.scale1 = 8.5 + Math.random() * 4;
      f.mesh.position.set(x + (Math.random() - 0.5) * 2, y + 0.8, z + (Math.random() - 0.5) * 2);
      f.mesh.scale.setScalar(f.scale0);
      f.mesh.material.opacity = 1;
      f.mesh.visible = true;
      if (i > 5) break;
    }
    this.emitParticles(x, y + 1.0, z, 'spark', 10);
    this.emitParticles(x, y + 1.5, z, 'smoke', 6);

    // Ragdoll blast pedestrians
    for (const p of this.peds) {
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        const power = (1 - d / radius) * 28 + 8;
        const nx = d > 0.1 ? dx / d : 1;
        const nz = d > 0.1 ? dz / d : 0;
        this.damagePed(p, 160 * (1 - d / radius) + 40, nx * power, nz * power, 9 + (1 - d / radius) * 8);
      }
    }

    // Blast nearby vehicles
    for (const v of this.vehicles) {
      const dx = v.x - x;
      const dz = v.z - z;
      const d = Math.hypot(dx, dz);
      if (d < radius) {
        const nx = d > 0.1 ? dx / d : 0;
        const nz = d > 0.1 ? dz / d : 1;
        v.speed += (1 - d / radius) * 16;
        v.x += nx * 1.4;
        v.z += nz * 1.4;
        v.deformation = Math.min(1, v.deformation + 0.45);
        v.health = Math.max(20, v.health - 65 * (1 - d / radius));
      }
    }

    // Player ragdoll knockback if too close!
    if (!this.activeVehicle) {
      const pdx = this.px - x;
      const pdz = this.pz - z;
      const pd = Math.hypot(pdx, pdz);
      if (pd < radius * 0.72) {
        const nx = pd > 0.1 ? pdx / pd : 1;
        const nz = pd > 0.1 ? pdz / pd : 0;
        this.playerRagdollTimer = 1.65;
        this.playerRagVx = nx * 16;
        this.playerRagVy = 8.5;
        this.playerRagVz = nz * 16;
        this.health = Math.max(5, this.health - 18);
      }
    }
    this.raiseWanted(2);
  }

  private spawnTracer(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
    const tr = this.tracers.find((t) => t.life <= 0);
    if (!tr) return;
    const pos = tr.line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, x1, y1, z1);
    pos.setXYZ(1, x2, y2, z2);
    pos.needsUpdate = true;
    tr.line.visible = true;
    tr.life = tr.maxLife;
  }

  public spawnPersonalVehicle(kind: VehicleKind, x?: number, z?: number, yaw?: number): void {
    const sx = x ?? this.px + Math.sin(this.pYaw) * 6;
    const sz = z ?? this.pz + Math.cos(this.pYaw) * 6;
    const syaw = yaw ?? this.pYaw;
    const y = kind === 'boat' ? WATER_Y - 0.1 : surfaceHeightAt(sx, sz);
    const rig = buildVehicleModel(kind, this.vehicleStyle, this.textures.contactShadow);
    rig.group.position.set(sx, y, sz);
    rig.group.rotation.y = syaw;
    this.scene.add(rig.group);
    this.vehicles.push({
      id: this.nextVehId++,
      kind,
      rig,
      x: sx,
      y,
      z: sz,
      yaw: syaw,
      speed: 0,
      vy: 0,
      steer: 0,
      health: VEHICLE_SPECS[kind].health,
      maxHealth: VEHICLE_SPECS[kind].health,
      pitch: 0,
      roll: 0,
      deformation: 0,
      headlights: this.timeOfDay < 6.5 || this.timeOfDay > 18.5,
      indicator: 'off',
    });
    if (!this.ownedVehicles.includes(kind)) this.ownedVehicles.push(kind);
    const glbKey = this.vehicleGlbKey(kind);
    const entry = glbKey ? this.glbCache[glbKey] : undefined;
    if (entry) {
      hydrateVehicleWithGlb(rig, kind, VEHICLE_SPECS[kind].length, entry);
    }
    this.audio.playChime('cash');
    this.emitHud();
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.audio.playChime('ui');
    this.showBanner(
      this.cameraMode === 'cockpit' ? 'Cockpit / First-Person' : 'Third-Person Chase',
      'Press V or Eye Icon to Switch',
      '#38bdf8',
    );
    this.emitHud();
  }

  private vehicleGlbKey(kind: VehicleKind): PackagedModelKey | null {
    if (kind === 'sports') return 'sports';
    if (kind === 'suv') return 'suv';
    if (kind === 'truck') return 'truck';
    if (kind === 'police') return 'police';
    if (kind === 'boat') return 'boat';
    return null;
  }

  private async hydratePackagedGlbActors(): Promise<void> {
    const keys: PackagedModelKey[] = ['sports', 'suv', 'truck', 'police', 'boat', 'humanWalk'];
    const loaded = await Promise.all(keys.map(async (k) => [k, await loadPackagedModel(k)] as const));
    if (this.disposed) return;

    for (const [k, entry] of loaded) {
      if (entry) this.glbCache[k] = entry;
    }

    // Upgrade vehicles to real glossy clearcoat GLB models (preserving wheels, lights, sirens & contact shadow)
    for (const v of this.vehicles) {
      if (v.isPoliceChopper) continue;
      const key = this.vehicleGlbKey(v.kind);
      const entry = key ? this.glbCache[key] : undefined;
      if (entry) {
        hydrateVehicleWithGlb(v.rig, v.kind, VEHICLE_SPECS[v.kind].length, entry);
      }
    }

    // Upgrade every 3rd pedestrian to a real rigged & animated skeletal human (CesiumMan CC-BY 4.0)
    const humanEntry = this.glbCache.humanWalk;
    if (humanEntry && humanEntry.animations.length > 0) {
      this.peds.forEach((ped, idx) => {
        if (idx % 3 !== 0) return;
        const skel = clonePackagedModel(humanEntry, true);
        normalizeToHeight(skel, 1.78);
        // Hide procedural body limbs inside the same group while keeping ragdoll & shadow intact
        ped.rig.torso.visible = false;
        ped.rig.head.visible = false;
        ped.rig.hairGroup.visible = false;
        ped.rig.glassesGroup.visible = false;
        ped.rig.leftArm.visible = false;
        ped.rig.rightArm.visible = false;
        ped.rig.leftLeg.visible = false;
        ped.rig.rightLeg.visible = false;
        ped.rig.group.add(skel);
        const mixer = new THREE.AnimationMixer(skel);
        const action = mixer.clipAction(humanEntry.animations[0]);
        action.timeScale = 0.8 + (idx % 3) * 0.14;
        action.play();
        ped.skelMixer = mixer;
        ped.skelRoot = skel;
      });
    }
  }

  public triggerHorn(): void {
    this.audio.unlock();
    this.audio.playHorn();
    // Make nearby pedestrians react & scatter briefly
    for (const ped of this.peds) {
      if (Math.hypot(ped.x - this.px, ped.z - this.pz) < 16) {
        ped.fleeTimer = 3.0;
      }
    }
  }

  public toggleHeadlights(): void {
    if (this.activeVehicle) {
      this.activeVehicle.headlights = !this.activeVehicle.headlights;
      this.audio.playChime('ui');
      this.emitHud();
    }
  }

  public toggleIndicator(dir: 'left' | 'right' | 'hazard'): void {
    if (!this.activeVehicle) return;
    this.activeVehicle.indicator = this.activeVehicle.indicator === dir ? 'off' : dir;
    this.audio.playChime('ui');
    this.emitHud();
  }

  public cycleRadio(): void {
    const order: RadioStationId[] = ['solis', 'bayou', 'pier', 'off'];
    const next = order[(order.indexOf(this.settings.radioStation) + 1) % order.length];
    this.settings.radioStation = next;
    this.audio.setRadioStation(next);
    this.audio.playChime('ui');
    this.emitHud();
  }

  public setRadioStation(station: RadioStationId): void {
    this.settings.radioStation = station;
    this.audio.setRadioStation(station);
    this.audio.playChime('ui');
    this.emitHud();
  }

  public toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.audio.setVolume(this.settings.masterVolume, this.settings.muted);
    this.emitHud();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.audio.setVolume(this.settings.masterVolume, this.settings.muted);
    this.audio.setRadioStation(this.settings.radioStation);
    this.applyGraphicsPreset(this.settings.graphicsPreset);
    this.emitHud();
  }

  private applyGraphicsPreset(preset: GraphicsPreset): void {
    if (this.isSoftwareGl) return;
    this.autoBloomDisabled = false;
    let shadowSize = 1024;
    if (preset === 'low') {
      this.renderer.shadowMap.enabled = false;
      this.currentResScale = 0.78;
      this.camera.far = 1100;
      this.world.streaming.setLodScale(0.75);
      if (this.bloomPass) this.bloomPass.enabled = false;
    } else if (preset === 'medium') {
      // iPhone XR tuned default: crisp shadows + zero multi-pass bloom overhead!
      this.renderer.shadowMap.enabled = true;
      shadowSize = 1024;
      this.currentResScale = Math.min(window.devicePixelRatio || 1, 1.15);
      this.camera.far = 1600;
      this.world.streaming.setLodScale(1.0);
      if (this.bloomPass) this.bloomPass.enabled = false;
    } else {
      this.renderer.shadowMap.enabled = true;
      shadowSize = 2048;
      this.currentResScale = Math.min(window.devicePixelRatio || 1, 1.75);
      this.camera.far = 2100;
      this.world.streaming.setLodScale(1.25);
      if (this.bloomPass) {
        this.bloomPass.enabled = true;
        this.bloomPass.strength = 0.34;
        this.bloomPass.radius = 0.42;
        this.bloomPass.threshold = 0.88;
      }
    }
    if (this.world.sunLight.shadow.mapSize.width !== shadowSize) {
      this.world.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.world.sunLight.shadow.map?.dispose();
      this.world.sunLight.shadow.map = null;
    }
    this.renderer.setPixelRatio(this.currentResScale);
    if (this.composer) {
      this.composer.setPixelRatio(this.currentResScale);
    }
    this.camera.updateProjectionMatrix();
  }

  public switchProtagonist(target: ProtagonistId, announce = true): void {
    if (target === this.protagonist) return;
    this.protagonist = target;
    const oldVisible = this.playerRig.group.visible;
    this.scene.remove(this.playerRig.group);
    this.playerRig = buildCharacterModel(
      target,
      this.characterStyles[target],
      this.textures.contactShadow,
    );
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.y = this.pYaw;
    this.playerRig.group.visible = oldVisible;
    this.syncEquippedWeaponMesh();
    this.scene.add(this.playerRig.group);
    if (announce) {
      this.audio.playChime('ui');
      this.showBanner(PROTAGONISTS[target].name, PROTAGONISTS[target].role, PROTAGONISTS[target].accent);
    }
    this.emitHud();
  }

  public updateCharacterStyle(partial: Partial<CharacterStyle>): void {
    const next = { ...this.characterStyles[this.protagonist], ...partial };
    this.characterStyles[this.protagonist] = next;
    if (partial.hairStyle) {
      const oldVisible = this.playerRig.group.visible;
      this.scene.remove(this.playerRig.group);
      this.playerRig = buildCharacterModel(this.protagonist, next, this.textures.contactShadow);
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.y = this.pYaw;
      this.playerRig.group.visible = oldVisible;
      this.scene.add(this.playerRig.group);
    } else {
      applyCharacterStyle(this.playerRig, next);
    }
    this.emitHud();
  }

  public updateVehicleStyle(partial: Partial<VehicleStyle>): void {
    this.vehicleStyle = { ...this.vehicleStyle, ...partial };
    const target = this.activeVehicle ?? this.vehicles.find((v) => !v.isTraffic && !v.isPolice && !v.isPoliceChopper);
    if (target) {
      target.rig.paintMaterials.forEach((m) => m.color.set(this.vehicleStyle.paint));
      target.rig.wheelMaterials.forEach((m) => m.color.set(this.vehicleStyle.wheels));
    }
    this.emitHud();
  }

  public setTimeAndWeather(time?: number, weather?: WeatherType): void {
    if (typeof time === 'number') this.timeOfDay = (time + 24) % 24;
    if (weather) this.weather = weather;
    this.updateAtmosphere(0);
    this.emitHud();
  }

  public fastTravel(x: number, z: number, label: string): void {
    this.travelLabel = label;
    this.mode = 'playing';
    this.emitHud();
    window.setTimeout(() => {
      if (this.disposed) return;
      const y = Math.max(WATER_Y + 0.5, surfaceHeightAt(x, z));
      if (this.activeVehicle) {
        this.activeVehicle.x = x;
        this.activeVehicle.y = y;
        this.activeVehicle.z = z;
        this.activeVehicle.speed = 0;
        this.activeVehicle.rig.group.position.set(x, y, z);
      }
      this.px = x;
      this.py = y;
      this.pz = z;
      this.playerRig.group.position.set(x, y, z);
      this.camPos.set(x + Math.sin(this.camYaw) * 8, y + 4.5, z + Math.cos(this.camYaw) * 8);
      this.camLook.set(x, y + 1.6, z);
      this.world.streaming.update(this.camera, this.px, this.pz);
      this.travelLabel = null;
      this.showBanner(label, 'Arrived Safely', '#14b8a6');
      this.emitHud();
    }, 320);
  }

  public startMission(missionId: string): void {
    const m = MISSIONS.find((x) => x.id === missionId);
    if (!m) return;
    if (m.protagonist !== this.protagonist) {
      this.switchProtagonist(m.protagonist, false);
    }
    this.activeMission = m;
    this.missionTimer = m.timeLimit ?? null;
    this.world.missionMarker.visible = true;
    const my = Math.max(WATER_Y + 0.2, surfaceHeightAt(m.targetX, m.targetZ));
    this.world.missionMarker.position.set(m.targetX, my, m.targetZ);

    if (m.wantedOnStart && this.wantedLevel < m.wantedOnStart) {
      this.raiseWanted(m.wantedOnStart - this.wantedLevel);
    }

    if (m.introCutscene.length > 0) {
      this.dialogueQueue = [...m.introCutscene];
      this.currentDialogue = this.dialogueQueue.shift() ?? null;
      this.dialogueTimer = this.currentDialogue?.duration ?? 3;
      this.cutsceneElapsed = 0;
      this.cutsceneShot = 0;
      this.mode = 'cutscene';
      setCharacterExpression(this.playerRig, PROTAGONISTS[this.protagonist].skinTone, 'intense');
    } else {
      this.mode = 'playing';
    }
    this.showBanner(m.title, m.objective, '#f59e0b');
    this.emitHud();
  }

  public skipCutscene(): void {
    this.dialogueQueue = [];
    this.currentDialogue = null;
    this.mode = 'playing';
    setCharacterExpression(this.playerRig, PROTAGONISTS[this.protagonist].skinTone, 'calm');
    this.emitHud();
  }

  public resolveChoice(optionId: string): void {
    if (!this.pendingChoice) return;
    const opt = this.pendingChoice.options.find((o) => o.id === optionId);
    if (!opt) return;
    this.storyChoices[this.pendingChoice.missionId] = optionId;
    this.cash += opt.rewardBonus;
    if (opt.wantedDelta > 0) this.raiseWanted(opt.wantedDelta);
    else if (opt.wantedDelta < 0) this.wantedLevel = Math.max(0, this.wantedLevel + opt.wantedDelta);
    const title = opt.label;
    this.pendingChoice = null;
    this.mode = 'playing';
    this.audio.playChime('mission');
    this.showBanner(title, `+$${opt.rewardBonus.toLocaleString()} Bonus`, '#22c55e');
    this.saveGame('auto', 'Auto Save');
    this.emitHud();
  }

  public respawnAfterFail(): void {
    this.health = 100;
    this.armor = 50;
    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.bustProgress = 0;
    this.policeState = 'clear';
    this.arrestWarning = null;
    this.arrestCutsceneTimer = 0;
    this.px = 92;
    this.pz = -18;
    this.py = surfaceHeightAt(this.px, this.pz);
    this.activeVehicle = null;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.cash = Math.max(0, this.cash - 200);
    this.mode = 'playing';
    this.showBanner('Back on the Strip', 'Hospital / Bail -$200', '#38bdf8');
    this.emitHud();
  }

  public raiseWanted(delta: number): void {
    const prev = this.wantedLevel;
    this.wantedLevel = Math.min(5, Math.max(0, this.wantedLevel + delta));
    this.wantedHeat = 16;
    if (this.wantedLevel > prev) {
      this.audio.playChime('wanted');
    }
  }

  public listSaves(): SaveSlotData[] {
    const ids = ['auto', 'slot1', 'slot2', 'slot3'];
    const out: SaveSlotData[] = [];
    for (const id of ids) {
      try {
        const raw = localStorage.getItem(SAVE_PREFIX + id);
        if (raw) out.push(JSON.parse(raw) as SaveSlotData);
      } catch {
        // ignore corrupt save
      }
    }
    return out;
  }

  public saveGame(slotId: string, label: string): void {
    const data: SaveSlotData = {
      slotId,
      label,
      savedAt: new Date().toLocaleString(),
      protagonist: this.protagonist,
      cash: this.cash,
      health: this.health,
      armor: this.armor,
      position: { x: this.px, y: this.py, z: this.pz, yaw: this.pYaw },
      completedMissions: [...this.completedMissions],
      activeMissionId: this.activeMission?.id ?? null,
      storyChoices: { ...this.storyChoices },
      characterStyles: {
        lucas: { ...this.characterStyles.lucas },
        maya: { ...this.characterStyles.maya },
      },
      vehicleStyle: { ...this.vehicleStyle },
      ownedVehicles: [...this.ownedVehicles],
      unlockedHomes: [...this.unlockedHomes],
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      settings: { ...this.settings },
    };
    try {
      localStorage.setItem(SAVE_PREFIX + slotId, JSON.stringify(data));
      this.saveToast = `Saved to ${label}`;
      this.saveToastTimer = 2.4;
      this.emitHud();
    } catch {
      // storage quota full
    }
  }

  public loadGame(slotId: string): boolean {
    try {
      const raw = localStorage.getItem(SAVE_PREFIX + slotId);
      if (!raw) return false;
      const d = JSON.parse(raw) as SaveSlotData;
      this.cash = d.cash;
      this.health = d.health;
      this.armor = d.armor;
      this.completedMissions = d.completedMissions ?? [];
      this.storyChoices = d.storyChoices ?? {};
      this.characterStyles = d.characterStyles ?? this.characterStyles;
      this.vehicleStyle = d.vehicleStyle ?? this.vehicleStyle;
      this.ownedVehicles = d.ownedVehicles ?? this.ownedVehicles;
      this.unlockedHomes = d.unlockedHomes ?? ['lucas_home', 'maya_home'];
      this.timeOfDay = d.timeOfDay ?? 17.5;
      this.weather = d.weather ?? 'clear';
      this.settings = {
        ...DEFAULT_SETTINGS,
        ...(d.settings ?? {}),
        controllerBindings: {
          ...DEFAULT_CONTROLLER_BINDINGS,
          ...(d.settings?.controllerBindings ?? {}),
        },
      };
      this.switchProtagonist(d.protagonist ?? 'lucas', false);
      this.px = d.position.x;
      this.pz = d.position.z;
      this.py = surfaceHeightAt(this.px, this.pz);
      this.pYaw = d.position.yaw;
      this.activeVehicle = null;
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(this.px, this.py, this.pz);
      if (d.activeMissionId) {
        const m = MISSIONS.find((x) => x.id === d.activeMissionId);
        if (m) {
          this.activeMission = m;
          this.world.missionMarker.visible = true;
          this.world.missionMarker.position.set(m.targetX, surfaceHeightAt(m.targetX, m.targetZ), m.targetZ);
        }
      }
      this.mode = 'playing';
      this.audio.setVolume(this.settings.masterVolume, this.settings.muted);
      this.audio.setRadioStation(this.settings.radioStation);
      this.showBanner('Game Loaded', d.label, '#14b8a6');
      this.emitHud();
      return true;
    } catch {
      return false;
    }
  }

  private showBanner(title: string, subtitle: string, color: string): void {
    this.banner = { title, subtitle, color };
    this.bannerTimer = 3.2;
  }

  // --- MAIN LOOP ---

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.isTimeoutFrame = true;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (this.disposed) return;
        const status = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.isTimeoutFrame = false;
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    // v1.1 Adaptive Auto-Quality Governor (protects iPhone XR from frame drops & thermal throttling)
    this.smoothDt = this.smoothDt * 0.92 + rawDt * 0.08;
    const rollingFps = 1 / Math.max(0.008, this.smoothDt);
    if (this.settings.dynamicResolution && !this.isSoftwareGl && this.mode === 'playing') {
      const targetDt = 1 / this.settings.targetFps;
      const cap =
        this.settings.graphicsPreset === 'high'
          ? Math.min(window.devicePixelRatio || 1, 1.75)
          : this.settings.graphicsPreset === 'medium'
            ? Math.min(window.devicePixelRatio || 1, 1.15)
            : 0.82;
      if (this.smoothDt > targetDt * 1.22 && this.currentResScale > 0.55) {
        this.currentResScale = Math.max(0.55, this.currentResScale - 0.05);
        this.renderer.setPixelRatio(this.currentResScale);
        this.composer?.setPixelRatio(this.currentResScale);
      } else if (this.smoothDt < targetDt * 0.85 && this.currentResScale < cap) {
        this.currentResScale = Math.min(cap, this.currentResScale + 0.02);
        this.renderer.setPixelRatio(this.currentResScale);
        this.composer?.setPixelRatio(this.currentResScale);
      }

      this.autoGovTimer += dt;
      if (this.autoGovTimer >= 2.0) {
        this.autoGovTimer = 0;
        if (rollingFps < 23) {
          this.autoBloomDisabled = true;
          if (this.bloomPass) this.bloomPass.enabled = false;
          this.world.streaming.setLodScale(Math.max(0.6, this.world.streaming.lodScale - 0.12));
        } else if (rollingFps > 31 && this.world.streaming.lodScale < (this.settings.graphicsPreset === 'high' ? 1.25 : 1.0)) {
          this.world.streaming.setLodScale(Math.min(this.settings.graphicsPreset === 'high' ? 1.25 : 1.0, this.world.streaming.lodScale + 0.06));
        }
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.updateSimulation(dt);
    }

    // v1.1 Frustum culling, sector streaming, skyscraper occlusion & 4-tier LOD update
    this.streamTick++;
    if (this.settings.graphicsPreset !== 'low' || this.streamTick % 2 === 0) {
      this.world.streaming.update(this.camera, this.px, this.pz);
    }

    // Only run multi-pass EffectComposer + Bloom on High preset (huge XR fill-rate win!)
    const useComposer =
      Boolean(this.composer) &&
      !this.isSoftwareGl &&
      this.settings.graphicsPreset === 'high' &&
      !this.autoBloomDisabled;
    if (useComposer) {
      this.composer!.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.justPressed = {};

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.085) {
      this.hudThrottle = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private updateSimulation(dt: number): void {
    // Banner / toast timers
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    if (this.saveToastTimer > 0) {
      this.saveToastTimer -= dt;
      if (this.saveToastTimer <= 0) this.saveToast = null;
    }

    // Read DualShock 4 / Standard Gamepad API if connected
    let gpMoveX = 0;
    let gpMoveY = 0;
    let gpGas = false;
    let gpBrake = false;
    let gpSprint = false;
    let gpFire = false;
    let gpAim = false;
    if (navigator.getGamepads) {
      const pad = Array.from(navigator.getGamepads()).find((p) => p);
      if (pad) {
        if (!this.hasController) {
          this.hasController = true;
          this.controllerName = pad.id || 'Wireless Controller';
        }
        const dz = this.settings.controllerDeadzone;
        const b = this.settings.controllerBindings;
        const ax0 = pad.axes[0] ?? 0;
        const ax1 = pad.axes[1] ?? 0;
        const ax2 = pad.axes[2] ?? 0;
        const ax3 = pad.axes[3] ?? 0;
        if (Math.abs(ax0) > dz) gpMoveX = ax0;
        if (Math.abs(ax1) > dz) gpMoveY = -ax1;
        this.controllerRightStick.x = Math.abs(ax2) > dz ? ax2 : 0;
        this.controllerRightStick.y = Math.abs(ax3) > dz ? ax3 : 0;

        const pressed = (idx: number) => Boolean(pad.buttons[idx]?.pressed);
        const justBtn = (idx: number) => pressed(idx) && !this.gpPrevButtons[idx];

        // Options button toggles pause in playing/paused mode
        if (justBtn(b.pause)) {
          if (this.mode === 'playing') this.setMode('paused');
          else if (this.mode === 'paused') this.setMode('playing');
        }

        if (this.mode === 'playing') {
          // L1 opens/holds Weapon Wheel — right stick selects slice instead of rotating camera
          const wheelHeld = pressed(b.weaponWheel);
          if (wheelHeld !== this.gpWeaponWheelActive) {
            this.gpWeaponWheelActive = wheelHeld;
            this.onWeaponWheelChange?.(wheelHeld);
          }

          if (!this.gpWeaponWheelActive) {
            const lookSens = (this.isAiming ? 1.45 * this.settings.aimSensitivity : 2.55) * this.settings.cameraSensitivity;
            if (Math.abs(ax2) > dz) this.camYaw -= ax2 * lookSens * dt;
            const inv = this.settings.invertY ? -1 : 1;
            if (Math.abs(ax3) > dz) {
              this.camPitch = Math.max(-0.34, Math.min(0.88, this.camPitch + ax3 * lookSens * 0.72 * inv * dt));
            }
          }

          // Triggers (L2/R2) — analog value friendly
          gpGas = (pad.buttons[b.fire]?.value ?? 0) > 0.25 || pressed(b.fire);
          gpBrake = (pad.buttons[b.aim]?.value ?? 0) > 0.25 || pressed(b.aim);
          gpFire = !this.activeVehicle && gpGas;
          gpAim = !this.activeVehicle && gpBrake;
          gpSprint = pressed(b.sprint);

          if (justBtn(b.jump)) this.jumpBufferTimer = 0.16;
          if (justBtn(b.crouch)) this.isCrouching = !this.isCrouching;
          if (justBtn(b.interact)) {
            if (this.activeVehicle) this.triggerHorn();
            else this.triggerInteract();
          }
          if (justBtn(b.enterExit)) this.triggerInteract();
          if (justBtn(b.reload)) this.reloadWeapon();
          if (justBtn(b.camera)) this.toggleCameraMode();
          // D-pad up/down radio & headlights, left/right weapon quick cycle
          if (justBtn(12)) this.toggleHeadlights();
          if (justBtn(13)) this.cycleRadio();
          if (justBtn(14)) this.cycleWeapon(-1);
          if (justBtn(15)) this.cycleWeapon(1);
        }

        this.gpPrevButtons = pad.buttons.map((bt) => Boolean(bt?.pressed));
      } else if (this.hasController) {
        this.hasController = false;
        this.controllerName = '';
        this.controllerRightStick.x = 0;
        this.controllerRightStick.y = 0;
      }
    }

    // Always animate world life on title & playing
    this.updateAtmosphere(dt);
    this.updateWildlife(dt);
    // Sync GPU ocean waves & moored sailboats to the exact same waveHeightAt() math!
    const stormFactor = this.weather === 'storm' ? 1 : this.weather === 'rain' ? 0.5 : 0;
    this.world.oceanUniforms.uTime.value = this.elapsed;
    this.world.oceanUniforms.uStorm.value = stormFactor;
    for (const bp of this.world.bobbingProps) {
      const wh = waveHeightAt(bp.x, bp.z, this.elapsed, stormFactor);
      const whFwd = waveHeightAt(bp.x + 1.5, bp.z, this.elapsed, stormFactor);
      const whSide = waveHeightAt(bp.x, bp.z + 1.5, this.elapsed, stormFactor);
      bp.mesh.position.y = bp.baseY + (wh - WATER_Y);
      bp.mesh.rotation.z = (whFwd - wh) * 0.14;
      bp.mesh.rotation.x = (whSide - wh) * 0.14;
    }
    // Gentle coastal wind sway on GLB palms, oaks, bushes & pines (stronger in rain/storm!)
    const windAmp = 0.018 + stormFactor * 0.042;
    for (const sf of this.world.swayFoliage) {
      sf.mesh.rotation.z = sf.baseRotZ + Math.sin(this.elapsed * 1.15 + sf.phase) * windAmp;
      sf.mesh.rotation.x = sf.baseRotX + Math.cos(this.elapsed * 0.85 + sf.phase * 1.2) * (windAmp * 0.6);
    }
    // Fade pooled water ripples & sand footprints
    for (const r of this.ripples) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(0.5 + t * r.scaleMax);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
    }
    for (const fp of this.footprints) {
      if (fp.life <= 0) continue;
      fp.life -= dt;
      if (fp.life <= 0) fp.mesh.visible = false;
    }
    this.updateTrafficLights(dt);
    this.world.lighthouseBeam.rotation.y += dt * 0.65;
    this.world.clouds.position.x = Math.sin(this.elapsed * 0.01) * 45;
    this.indicatorBlinkTimer += dt;

    // Spin mission beacon & cash drop
    if (this.world.missionMarker.visible) {
      this.world.missionMarker.rotation.y += dt * 1.4;
    }
    if (this.cashDropActive) {
      this.cashDropMesh.rotation.y += dt * 2.2;
      this.cashDropMesh.position.y = surfaceHeightAt(this.cashDropPos.x, this.cashDropPos.z) + 1.2 + Math.sin(this.elapsed * 3.2) * 0.25;
    }

    if (this.mode === 'title') {
      // Sweeping golden-hour aerial showcase camera over Sunset Strip, Downtown Skyline & Bay Bridge
      const a = this.elapsed * 0.11;
      this.camera.position.set(175 + Math.cos(a) * 55, 48 + Math.sin(a * 0.7) * 8, -20 + Math.sin(a) * 95);
      this.camera.lookAt(12, 16, -28);
      this.updateTrafficAI(dt);
      this.updatePedestrians(dt);
      return;
    }

    if (this.mode === 'paused' || this.mode === 'busted' || this.mode === 'wasted') {
      this.audio.update(dt, false, null, 0, 0, this.weather, 0, false, false, false, false);
      return;
    }

    if (this.mode === 'cutscene') {
      this.cutsceneElapsed += dt;
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) {
        if (this.dialogueQueue.length > 0) {
          this.currentDialogue = this.dialogueQueue.shift() ?? null;
          this.dialogueTimer = this.currentDialogue?.duration ?? 3.0;
          this.cutsceneShot = (this.cutsceneShot + 1) % 3;
          this.cutsceneElapsed = 0;
        } else {
          this.skipCutscene();
        }
      }
      // Multi-shot scripted cinematic choreography (drone establish → low hero reveal → over-shoulder)
      const off = this.currentDialogue?.camOffset ?? [7, 3.8, 9];
      const ct = this.cutsceneElapsed;
      const cosY = Math.cos(this.pYaw);
      const sinY = Math.sin(this.pYaw);
      let targetFov = 50;
      if (this.cutsceneShot === 0) {
        // Shot A: Wide establishing drone descent sweeping past the protagonist & skyline
        _v3.set(
          this.px + (off[0] * 1.45) * Math.cos(ct * 0.18 + 0.5) - 2.5,
          this.py + Math.max(2.6, off[1] * 1.4 - ct * 0.35),
          this.pz + (off[2] * 1.45) * Math.sin(ct * 0.18 + 0.5),
        );
        _v3b.set(this.px, this.py + 1.85, this.pz);
        targetFov = 52;
      } else if (this.cutsceneShot === 1) {
        // Shot B: Low-angle heroic 3/4 dolly reveal
        _v3.set(
          this.px + sinY * 5.2 + cosY * (3.6 - ct * 0.45),
          this.py + 1.18 + Math.sin(ct * 0.6) * 0.08,
          this.pz + cosY * 5.2 - sinY * (3.6 - ct * 0.45),
        );
        _v3b.set(this.px, this.py + 1.55, this.pz);
        targetFov = 46;
      } else {
        // Shot C: Intimate over-the-shoulder speaker framing with gentle push-in
        const push = Math.max(2.4, 4.1 - ct * 0.32);
        _v3.set(
          this.px - sinY * push + cosY * 1.45,
          this.py + 1.92,
          this.pz - cosY * push - sinY * 1.45,
        );
        _v3b.set(this.px + sinY * 12, this.py + 1.65, this.pz + cosY * 12);
        targetFov = 48;
      }
      const lerpAlpha = 1 - Math.exp(-2.8 * dt);
      this.camPos.lerp(_v3, lerpAlpha);
      this.camLook.lerp(_v3b, 1 - Math.exp(-4.5 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // --- ACTIVE GAMEPLAY ---
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 45) {
      this.autoSaveTimer = 0;
      this.saveGame('auto', 'Auto Save');
    }

    // Collect normalized input
    let moveX = this.mobileInput.moveX + gpMoveX;
    let moveY = this.mobileInput.moveY + gpMoveY;
    if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.mobileInput.steerLeft) moveX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.mobileInput.steerRight) moveX += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.mobileInput.gas || gpGas) moveY += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.mobileInput.brake || gpBrake) moveY -= 1;
    moveX = Math.max(-1, Math.min(1, moveX));
    moveY = Math.max(-1, Math.min(1, moveY));

    const sprinting = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.mobileInput.sprint || gpSprint);
    const climbOrHandbrake = Boolean(this.keys['Space'] || this.mobileInput.jump);
    const descendOrCrouch = Boolean(this.keys['KeyC'] || this.mobileInput.crouch);
    this.isAiming = this.activeVehicle ? false : Boolean(this.isAiming || this.mobileInput.aim || gpAim);

    let speedNorm = 0;
    let isMovingOnFoot = false;

    // Combat cooldowns & FX timers
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 12, dt);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.playerRig.muzzleFlash.visible = false;
    }
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const spec = WEAPONS[this.weaponId];
        const st = this.weaponStats[this.weaponId];
        const need = spec.magSize - st.mag;
        const take = Math.min(need, st.reserve);
        st.mag += take;
        st.reserve -= take;
      }
    }

    // Automatic weapon fire while holding F, mobile FIRE button, or DualShock 4 R2
    if (!this.activeVehicle && !this.gpWeaponWheelActive && (this.keys['KeyF'] || this.mobileInput.fire || gpFire)) {
      const spec = WEAPONS[this.weaponId];
      if (spec.automatic || this.justPressed['KeyF'] || this.mobileInput.fire || gpFire) {
        this.triggerFire();
      }
    }

    // Update bullet tracers
    for (const tr of this.tracers) {
      if (tr.life <= 0) continue;
      tr.life -= dt;
      if (tr.life <= 0) tr.line.visible = false;
    }

    // Update active RPG rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.life -= dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.mesh.position.set(r.x, r.y, r.z);
      if (Math.random() < 0.7) this.emitParticles(r.x, r.y, r.z, 'smoke', 1);

      const gy = surfaceHeightAt(r.x, r.z);
      let explode = r.life <= 0 || r.y <= gy + 0.35;
      if (!explode) {
        for (const v of this.vehicles) {
          if (Math.hypot(v.x - r.x, v.z - r.z) < 2.9 && Math.abs(v.y + 0.9 - r.y) < 2.2) {
            explode = true;
            break;
          }
        }
      }
      if (!explode) {
        for (const p of this.peds) {
          if (Math.hypot(p.x - r.x, p.z - r.z) < 1.5 && Math.abs(p.y + 1.0 - r.y) < 1.8) {
            explode = true;
            break;
          }
        }
      }
      if (explode) {
        this.scene.remove(r.mesh);
        this.rockets.splice(i, 1);
        this.triggerExplosion(r.x, Math.max(gy, r.y), r.z, 13);
      }
    }

    // Update fireball explosion sprites
    for (const f of this.fireballs) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.mesh.visible = false;
        continue;
      }
      const t = 1 - f.life / f.maxLife;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.scale.setScalar(THREE.MathUtils.lerp(f.scale0, f.scale1, t));
      f.mesh.material.opacity = 1 - t * t;
    }

    if (this.activeVehicle) {
      this.updatePlayerVehicle(dt, this.activeVehicle, moveX, moveY, climbOrHandbrake, descendOrCrouch);
      speedNorm = Math.min(1, Math.abs(this.activeVehicle.speed) / VEHICLE_SPECS[this.activeVehicle.kind].maxSpeed);
    } else if (this.playerRagdollTimer > 0) {
      // Player ragdoll knockback tumble physics!
      this.playerRagdollTimer -= dt;
      this.playerRagVy -= 22 * dt;
      this.px = Math.max(-WORLD_HALF + 20, Math.min(WORLD_HALF - 20, this.px + this.playerRagVx * dt));
      this.pz = Math.max(-WORLD_HALF + 20, Math.min(WORLD_HALF - 20, this.pz + this.playerRagVz * dt));
      this.py += this.playerRagVy * dt;
      const gy = surfaceHeightAt(this.px, this.pz);
      if (this.py <= gy + 0.1) {
        this.py = gy + 0.1;
        this.playerRagVy = Math.abs(this.playerRagVy) * 0.35;
        this.playerRagVx *= 0.65;
        this.playerRagVz *= 0.65;
      }
      this.playerRagRotX += dt * 11;
      this.playerRagRotZ += dt * 7;
      this.playerRig.group.position.set(this.px, this.py + 0.35, this.pz);
      this.playerRig.group.rotation.set(this.playerRagRotX, this.pYaw, this.playerRagRotZ);
      this.playerRig.leftArm.rotation.x = Math.sin(this.elapsed * 20) * 1.4;
      this.playerRig.rightArm.rotation.x = -Math.sin(this.elapsed * 20) * 1.4;
      this.playerRig.leftLeg.rotation.x = Math.cos(this.elapsed * 18) * 1.2;
      this.playerRig.rightLeg.rotation.x = -Math.cos(this.elapsed * 18) * 1.2;
      if (this.playerRagdollTimer <= 0) {
        this.playerRagRotX = 0;
        this.playerRagRotZ = 0;
        this.playerRig.group.rotation.set(0, this.pYaw, 0);
      }
    } else {
      isMovingOnFoot = this.updatePlayerOnFoot(dt, moveX, moveY, sprinting);
    }

    this.updateTrafficAI(dt);
    this.updatePoliceAI(dt);
    this.updatePedestrians(dt);
    this.updateParticles(dt);
    this.updateRain(dt);
    this.updateMissionsAndPickups(dt);
    this.updateCamera(dt, speedNorm);

    // Compute audio cues
    let sirenProx = 0;
    if (this.wantedLevel > 0) {
      for (const v of this.vehicles) {
        if (!v.isPolice) continue;
        const d = Math.hypot(v.x - this.px, v.z - this.pz);
        if (d < 85) sirenProx = Math.max(sirenProx, 1 - d / 85);
      }
      if (this.policeChopper?.rig.group.visible) {
        sirenProx = Math.max(sirenProx, 0.55);
      }
    }
    const beachProx = Math.max(0, 1 - Math.abs(this.px - 155) / 90);
    const currentSurface: SurfaceType = getSurfaceType(this.px, this.pz);
    this.audio.update(
      dt,
      Boolean(this.activeVehicle),
      this.activeVehicle?.kind ?? null,
      speedNorm,
      sirenProx,
      this.weather,
      beachProx,
      isMovingOnFoot,
      sprinting,
      this.isSwimming,
      true,
      currentSurface,
      currentSurface === 'interior',
    );
  }

  private updatePlayerOnFoot(dt: number, moveX: number, moveY: number, sprinting: boolean): boolean {
    if (this.sharedHeadlight) this.sharedHeadlight.intensity = 0;
    const moveMag = Math.min(1, Math.hypot(moveX, moveY));
    const groundY = surfaceHeightAt(this.px, this.pz);
    const surface = getSurfaceType(this.px, this.pz);
    this.isSwimming = groundY < WATER_Y - 0.35;

    const surfaceSpeedMult = surface === 'mud' ? 0.78 : surface === 'sand' ? 0.88 : 1.0;
    let speed = (this.isSwimming ? 4.4 : this.isCrouching ? 3.2 : 6.2) * surfaceSpeedMult;
    if (sprinting && moveMag > 0.1 && this.stamina > 2) {
      speed *= this.isSwimming ? 1.35 : 1.72;
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 16);
    }

    let actualDist = 0;
    if (moveMag > 0.08 && !this.isResting) {
      // Camera-relative movement direction
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);
      const dirX = fwdX * moveY + rightX * moveX;
      const dirZ = fwdZ * moveY + rightZ * moveX;
      const norm = Math.max(0.001, Math.hypot(dirX, dirZ));
      const nx = (dirX / norm) * moveMag;
      const nz = (dirZ / norm) * moveMag;

      const prevX = this.px;
      const prevZ = this.pz;
      const candX = Math.max(-WORLD_HALF + 20, Math.min(WORLD_HALF - 20, this.px + nx * speed * dt));
      const candZ = Math.max(-WORLD_HALF + 20, Math.min(WORLD_HALF - 20, this.pz + nz * speed * dt));
      const resolved = this.resolveBoxCollisions(candX, candZ, 0.56, this.py + 1.0);
      this.px = resolved.x;
      this.pz = resolved.z;
      actualDist = Math.hypot(this.px - prevX, this.pz - prevZ);

      const targetYaw = this.isAiming ? this.camYaw + Math.PI : Math.atan2(nx, nz);
      this.pYaw = lerpAngle(this.pYaw, targetYaw, 1 - Math.exp(-14 * dt));
      // Sync stride phase DIRECTLY to ground displacement (eliminates foot sliding!)
      const strideLen = this.isSwimming ? 1.85 : sprinting ? 1.25 : 0.92;
      this.walkPhase += (actualDist / strideLen) * Math.PI * 1.45;

      // Surface footprints on beach sand/bayou mud & ripples while swimming
      this.fpTimer -= dt;
      if (!this.isSwimming && (surface === 'sand' || surface === 'mud') && actualDist > 0.01 && this.fpTimer <= 0) {
        this.fpTimer = sprinting ? 0.24 : 0.36;
        this.placeFootprint(this.px, groundY, this.pz, this.pYaw);
      }
      this.rippleTimer -= dt;
      if (this.isSwimming && this.rippleTimer <= 0) {
        this.rippleTimer = sprinting ? 0.28 : 0.48;
        this.spawnWaterRipple(this.px, this.pz, 2.8);
        this.emitParticles(this.px, WATER_Y + 0.15, this.pz, 'smoke', 1);
      }
    }

    // Coyote time & jump buffer
    this.prevOnGround = this.onGround;
    if (this.onGround) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const storm = this.weather === 'storm' ? 1 : this.weather === 'rain' ? 0.5 : 0;
    const floorY = this.isSwimming
      ? waveHeightAt(this.px, this.pz, this.elapsed, storm) - 0.85
      : surfaceHeightAt(this.px, this.pz);
    if (!this.isSwimming && this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.pVy = 7.8;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    this.pVy -= (this.isSwimming ? 10 : 22) * dt;
    this.py += this.pVy * dt;
    if (this.py <= floorY) {
      if (!this.prevOnGround && this.pVy < -3.5) {
        this.landingCompress = Math.min(0.24, Math.abs(this.pVy) * 0.02);
      }
      this.py = floorY;
      this.pVy = 0;
      this.onGround = true;
    } else if (this.isSwimming) {
      this.py = THREE.MathUtils.lerp(this.py, floorY, 1 - Math.exp(-6 * dt));
      this.pVy = 0;
      this.onGround = true;
    }
    this.landingCompress = THREE.MathUtils.damp(this.landingCompress, 0, 12, dt);

    // Turning bank lean based on angular velocity
    let yawDelta = this.pYaw - this.prevPYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevPYaw = this.pYaw;
    const targetBank = THREE.MathUtils.clamp(yawDelta * 2.2, -0.18, 0.18) * (actualDist > 0.005 ? 1 : 0);
    this.turnLean = THREE.MathUtils.damp(this.turnLean, targetBank, 9, dt);

    // Articulated character animation (zero-slide walk, run, sprint, bank, jump tuck, land squash, swim, rest, ADS)
    const rig = this.playerRig;
    rig.group.position.set(this.px, this.py, this.pz);
    rig.group.rotation.y = this.pYaw;

    const movingVel = actualDist / Math.max(0.001, dt);
    const isMoving = movingVel > 0.35;
    const breath = !isMoving ? Math.sin(this.elapsed * 2.4) * 0.015 : 0;
    const isAirborne = !this.onGround && !this.isSwimming;
    const swingAmp = Math.min(1, movingVel / (sprinting ? 9.5 : 5.8)) * (sprinting ? 0.94 : 0.62);
    const swing = isMoving ? Math.sin(this.walkPhase) * swingAmp : 0;

    if (isAirborne) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.58, 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.38, 12, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.95, 12, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, this.weaponId !== 'unarmed' ? -1.35 : -0.95, 12, dt);
    } else if (this.isResting) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.9, 8, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.9, 8, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.35, 8, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.35, 8, dt);
    } else {
      const targetLL = this.isSwimming ? swing * 0.55 : swing;
      const targetRL = this.isSwimming ? -swing * 0.55 : -swing;
      const targetLA = this.isSwimming ? -1.4 + swing * 0.72 : (this.isAiming && this.weaponId !== 'unarmed' ? -1.15 : -swing * 0.85);
      const targetRA = this.isSwimming ? -1.4 - swing * 0.72 : (this.weaponId !== 'unarmed' ? -1.38 - this.recoilKick : swing * 0.85);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLL, 15, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRL, 15, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLA, 15, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRA, 18, dt);
    }

    // Slope pitch adjustment
    const gFwd = surfaceHeightAt(this.px + Math.sin(this.pYaw) * 0.7, this.pz + Math.cos(this.pYaw) * 0.7);
    const slopePitch = !this.isSwimming && this.onGround ? THREE.MathUtils.clamp((gFwd - groundY) * 0.25, -0.22, 0.22) : 0;
    const targetLean = this.isSwimming
      ? 0.42
      : this.isCrouching
        ? 0.3
        : isMoving
          ? (sprinting ? 0.2 : 0.08) + slopePitch
          : slopePitch;
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetLean, 9, dt);
    const targetRoll = this.isSwimming && isMoving ? Math.sin(this.walkPhase) * 0.14 : this.turnLean;
    rig.group.rotation.z = THREE.MathUtils.damp(rig.group.rotation.z, targetRoll, 9, dt);

    const bob = isMoving ? Math.abs(swing) * 0.048 : 0;
    const crouchOff = this.isCrouching || this.isResting ? 0.24 : 0;
    rig.torso.position.y = 1.18 - crouchOff - this.landingCompress + bob + breath;
    rig.head.position.y = 1.66 - crouchOff - this.landingCompress + bob + breath * 1.15;
    rig.head.rotation.y = !isMoving ? Math.sin(this.elapsed * 0.85) * 0.14 : THREE.MathUtils.damp(rig.head.rotation.y, 0, 8, dt);
    rig.hairGroup.position.y = rig.head.position.y;
    rig.hairGroup.rotation.y = rig.head.rotation.y;
    rig.glassesGroup.position.y = rig.head.position.y + 0.03;

    return isMoving;
  }

  private updatePlayerVehicle(
    dt: number,
    v: VehicleEntity,
    moveX: number,
    moveY: number,
    spaceHeld: boolean,
    crouchHeld: boolean,
  ): void {
    const spec = VEHICLE_SPECS[v.kind];

    if (spec.isAir) {
      // Intuitive Helicopter flight controls
      const lift = spaceHeld ? 12 : crouchHeld ? -10 : 0;
      v.vy = THREE.MathUtils.damp(v.vy, lift, 4, dt);
      v.y = Math.max(surfaceHeightAt(v.x, v.z), Math.min(115, v.y + v.vy * dt));
      v.yaw -= moveX * spec.turnRate * dt;
      v.speed = THREE.MathUtils.damp(v.speed, moveY * spec.maxSpeed, 2.2, dt);
      v.x = Math.max(-WORLD_HALF + 25, Math.min(WORLD_HALF - 25, v.x + Math.sin(v.yaw) * v.speed * dt));
      v.z = Math.max(-WORLD_HALF + 25, Math.min(WORLD_HALF - 25, v.z + Math.cos(v.yaw) * v.speed * dt));
      v.pitch = THREE.MathUtils.damp(v.pitch, moveY * 0.22, 5, dt);
      v.roll = THREE.MathUtils.damp(v.roll, -moveX * 0.28, 5, dt);
      if (v.rig.mainRotor) v.rig.mainRotor.rotation.y += dt * 26;
      if (v.rig.tailRotor) v.rig.tailRotor.rotation.x += dt * 38;
      if (v.rig.contactShadow) {
        v.rig.contactShadow.position.y = surfaceHeightAt(v.x, v.z) - v.y + 0.06;
        v.rig.contactShadow.scale.setScalar(Math.max(0.35, 1 - (v.y - surfaceHeightAt(v.x, v.z)) / 65));
      }
      this.syncVehicleTransform(v);
      this.px = v.x;
      this.py = v.y;
      this.pz = v.z;
      this.pYaw = v.yaw;
      return;
    }

    const stormFactor = this.weather === 'storm' ? 1 : this.weather === 'rain' ? 0.5 : 0;
    const vehSurface = spec.isWater ? 'water' : getSurfaceType(v.x, v.z);
    const isWetRoad = (this.weather === 'rain' || this.weather === 'storm') && vehSurface === 'asphalt';
    const gripMult =
      vehSurface === 'mud' ? 0.62 : vehSurface === 'sand' ? 0.76 : vehSurface === 'grass' ? 0.84 : isWetRoad ? 0.86 : 1.0;
    const dragRate = vehSurface === 'mud' ? 3.8 : vehSurface === 'sand' ? 2.8 : vehSurface === 'grass' ? 2.2 : 1.9;
    const maxSpeedSurf = spec.maxSpeed * (vehSurface === 'mud' ? 0.65 : vehSurface === 'sand' ? 0.8 : 1.0);

    // Acceleration, braking & reverse (tuned by surface!)
    const prevSpeed = v.speed;
    if (moveY > 0.05) {
      v.speed += spec.accel * moveY * gripMult * dt;
    } else if (moveY < -0.05) {
      if (v.speed > 1.5) v.speed += spec.brake * moveY * gripMult * dt;
      else v.speed += spec.accel * 0.65 * moveY * gripMult * dt;
    } else {
      v.speed *= Math.exp(-dragRate * dt);
    }
    if (spaceHeld) {
      v.speed *= Math.exp(-5.8 * gripMult * dt);
    }
    v.speed = Math.max(-spec.reverseSpeed, Math.min(maxSpeedSurf, v.speed));

    // Steering & suspension roll/pitch
    const speedFactor = Math.min(1, Math.abs(v.speed) / 8);
    const revSign = v.speed >= -0.1 ? 1 : -1;
    v.steer = THREE.MathUtils.damp(v.steer, -moveX * 0.48, 10, dt);
    if (Math.abs(v.speed) > 0.35) {
      const driftBoost = spaceHeld ? 1.45 : isWetRoad || vehSurface === 'sand' ? 1.18 : 1.0;
      v.yaw += -moveX * spec.turnRate * speedFactor * driftBoost * revSign * dt;
    }

    const candX = Math.max(-WORLD_HALF + 20, Math.min(WORLD_HALF - 20, v.x + Math.sin(v.yaw) * v.speed * dt));
    const candZ = Math.max(-WORLD_HALF + 20, Math.min(WORLD_HALF - 20, v.z + Math.cos(v.yaw) * v.speed * dt));

    if (spec.isWater) {
      // Boat wave buoyancy synced with GPU ocean shader + wake ripples
      const gy = groundHeightAt(candX, candZ);
      if (gy < WATER_Y + 0.15) {
        v.x = candX;
        v.z = candZ;
      } else {
        v.speed *= -0.3;
        this.audio.playImpact(0.35);
      }
      const wh = waveHeightAt(v.x, v.z, this.elapsed, stormFactor);
      const whAhead = waveHeightAt(v.x + Math.sin(v.yaw) * 2.5, v.z + Math.cos(v.yaw) * 2.5, this.elapsed, stormFactor);
      const whSide = waveHeightAt(v.x + Math.cos(v.yaw) * 1.4, v.z - Math.sin(v.yaw) * 1.4, this.elapsed, stormFactor);
      v.y = wh - 0.14;
      v.pitch = THREE.MathUtils.damp(
        v.pitch,
        -(whAhead - wh) * 0.16 - Math.min(0.18, Math.abs(v.speed) * 0.006),
        6,
        dt,
      );
      v.roll = THREE.MathUtils.damp(v.roll, (whSide - wh) * 0.18 - moveX * speedFactor * 0.22, 6, dt);

      this.rippleTimer -= dt;
      if (Math.abs(v.speed) > 2.2 && this.rippleTimer <= 0) {
        this.rippleTimer = 0.24;
        this.spawnWaterRipple(v.x - Math.sin(v.yaw) * 2.8, v.z - Math.cos(v.yaw) * 2.8, 4.6);
      }
    } else {
      // Sub-stepped land vehicle collision vs buildings (zero high-speed tunneling!)
      const stepDist = Math.hypot(candX - v.x, candZ - v.z);
      const subSteps = Math.max(1, Math.min(4, Math.ceil(stepDist / 0.85)));
      let rx = v.x;
      let rz = v.z;
      let anyHit = false;
      const sx = (candX - v.x) / subSteps;
      const sz = (candZ - v.z) / subSteps;
      for (let i = 0; i < subSteps; i++) {
        const res = this.resolveBoxCollisions(rx + sx, rz + sz, spec.width * 0.72, v.y + 0.9);
        rx = res.x;
        rz = res.z;
        if (res.hit) {
          anyHit = true;
          break;
        }
      }
      if (anyHit) {
        const impact = Math.abs(v.speed) / spec.maxSpeed;
        const impactDirX = rx - candX;
        const impactDirZ = rz - candZ;
        v.speed *= -0.3;
        if (impact > 0.16) {
          this.onVehicleCrash(v, impact, impactDirX, impactDirZ);
        }
      }
      v.x = rx;
      v.z = rz;
      const targetY = surfaceHeightAt(v.x, v.z);
      if (targetY < WATER_Y - 0.6) {
        v.speed *= 0.85; // slow dramatically in water
      }
      // Subtle off-road suspension chatter on sand/mud/grass
      const offroadBump =
        (vehSurface === 'sand' || vehSurface === 'mud' || vehSurface === 'grass') && Math.abs(v.speed) > 3
          ? Math.sin(this.elapsed * 24 + v.x * 0.5) * 0.045 * speedFactor
          : 0;
      v.y = THREE.MathUtils.damp(v.y, Math.max(WATER_Y - 0.85, targetY) + offroadBump, 14, dt);

      const accelDelta = (v.speed - prevSpeed) / Math.max(0.001, dt);
      v.pitch = THREE.MathUtils.damp(v.pitch, THREE.MathUtils.clamp(-accelDelta * 0.0045, -0.1, 0.1), 8, dt);
      v.roll = THREE.MathUtils.damp(v.roll, moveX * speedFactor * (v.kind === 'motorcycle' ? -0.36 : 0.11), 8, dt);
    }

    // Visual wheel spin & steer
    v.rig.frontWheelPivots.forEach((p) => {
      p.rotation.y = v.steer;
    });
    v.rig.wheels.forEach((w) => {
      w.rotation.x += (v.speed / 0.38) * dt;
    });

    // Brake lights, headlight bulbs & 1 SHARED SpotLight on active player vehicle!
    const isBraking = moveY < -0.05 || spaceHeld;
    const isNight = this.timeOfDay < 6.5 || this.timeOfDay > 18.5;
    const isWet = this.weather === 'rain' || this.weather === 'storm';
    const lightsActive = v.headlights || isNight || isWet;
    v.rig.brakeLightMats.forEach((m) => m.color.set(isBraking ? '#ff2a2a' : '#6b0f0f'));
    v.rig.headlightMats.forEach((m) => m.color.set(lightsActive ? '#fffef0' : '#9c927d'));
    if (this.sharedHeadlight) {
      if (lightsActive && !spec.isWater && !spec.isAir) {
        this.sharedHeadlight.intensity = isNight ? 10.0 : 4.6;
        this.sharedHeadlight.position.set(
          v.x + Math.sin(v.yaw) * 2.1,
          v.y + 1.05,
          v.z + Math.cos(v.yaw) * 2.1,
        );
        this.sharedHeadlight.target.position.set(
          v.x + Math.sin(v.yaw) * 26,
          v.y + 0.1,
          v.z + Math.cos(v.yaw) * 26,
        );
      } else {
        this.sharedHeadlight.intensity = 0;
      }
    }
    const blinkOn = Math.floor(this.indicatorBlinkTimer * 2.5) % 2 === 0;
    v.rig.indicatorLeftMats.forEach((m) => m.color.set(blinkOn && (v.indicator === 'left' || v.indicator === 'hazard') ? '#fbbf24' : '#453200'));
    v.rig.indicatorRightMats.forEach((m) => m.color.set(blinkOn && (v.indicator === 'right' || v.indicator === 'hazard') ? '#fbbf24' : '#453200'));

    // Pooled tire skid marks on asphalt, sand/mud tracks off-road, and dust/smoke puffs!
    this.skidTimer = Math.max(0, this.skidTimer - dt);
    const isOffroadMoving =
      !spec.isWater && !spec.isAir && (vehSurface === 'sand' || vehSurface === 'mud') && Math.abs(v.speed) > 4.5;
    const isDrifting =
      !spec.isWater &&
      !spec.isAir &&
      Math.abs(v.speed) > 9 &&
      (spaceHeld || (moveY < -0.25 && v.speed > 13) || (Math.abs(moveX) > 0.65 && Math.abs(v.speed) > 17));
    if ((isDrifting || isOffroadMoving) && this.skidTimer <= 0) {
      this.skidTimer = isOffroadMoving && !isDrifting ? 0.08 : 0.045;
      const cosY = Math.cos(v.yaw);
      const sinY = Math.sin(v.yaw);
      const halfTrack = spec.width * 0.42;
      const rearOff = spec.length * 0.34;
      const gy = surfaceHeightAt(v.x, v.z);
      const placeFn = (x: number, y: number, z: number, yaw: number) =>
        isOffroadMoving ? this.placeSandTrack(x, y, z, yaw) : this.placeSkidMark(x, y, z, yaw);
      if (v.kind === 'motorcycle') {
        const wx = v.x - sinY * rearOff;
        const wz = v.z - cosY * rearOff;
        placeFn(wx, gy, wz, v.yaw);
        this.emitParticles(wx, gy + 0.18, wz, 'smoke', 1);
      } else {
        const lx = v.x - sinY * rearOff - cosY * halfTrack;
        const lz = v.z - cosY * rearOff + sinY * halfTrack;
        const rx = v.x - sinY * rearOff + cosY * halfTrack;
        const rz = v.z - cosY * rearOff - sinY * halfTrack;
        placeFn(lx, gy, lz, v.yaw);
        placeFn(rx, gy, rz, v.yaw);
        if (Math.random() < (isOffroadMoving ? 0.55 : 0.7)) {
          this.emitParticles(Math.random() < 0.5 ? lx : rx, gy + 0.18, Math.random() < 0.5 ? lz : rz, 'smoke', 1);
        }
      }
    }

    // Vehicle-to-vehicle collisions
    for (const other of this.vehicles) {
      if (other.id === v.id || other.isPoliceChopper) continue;
      const dx = other.x - v.x;
      const dz = other.z - v.z;
      const dist = Math.hypot(dx, dz);
      const minDist = (spec.width + VEHICLE_SPECS[other.kind].width) * 0.62 + 1.4;
      if (dist < minDist && dist > 0.01) {
        const push = (minDist - dist) * 0.55;
        const nx = dx / dist;
        const nz = dz / dist;
        v.x -= nx * push;
        v.z -= nz * push;
        other.x += nx * push;
        other.z += nz * push;
        const relImpact = Math.abs(v.speed) / 28;
        if (relImpact > 0.2) {
          this.onVehicleCrash(v, Math.min(1, relImpact), -nx, -nz);
          v.speed *= 0.65;
          if (other.isPolice) this.raiseWanted(1);
        }
      }
    }

    // Vehicle-to-pedestrian RAGDOLL collision!
    if (!spec.isWater && !spec.isAir && Math.abs(v.speed) > 4.5) {
      for (const p of this.peds) {
        if (p.ragdoll) continue;
        const dx = p.x - v.x;
        const dz = p.z - v.z;
        if (Math.hypot(dx, dz) < spec.width * 0.92 + 0.65) {
          const hitPower = Math.max(8, Math.abs(v.speed) * 0.95);
          const nx = Math.sin(v.yaw) * (v.speed >= 0 ? 1 : -1);
          const nz = Math.cos(v.yaw) * (v.speed >= 0 ? 1 : -1);
          this.damagePed(p, hitPower * 3.5, nx * hitPower + dx * 2, nz * hitPower + dz * 2, 7.5 + hitPower * 0.25);
          this.audio.playImpact(Math.min(1, hitPower / 24));
          this.cameraShake = Math.min(0.45, this.cameraShake + 0.16);
          this.raiseWanted(1);
        }
      }
    }

    // Smoke when damaged
    if (v.health < v.maxHealth * 0.4 && Math.random() < dt * 8) {
      this.emitParticles(v.x, v.y + 1.2, v.z, 'smoke', 1);
    }

    // Gentle camera align behind moving vehicle when user isn't dragging
    if (!this.isDraggingCam && Math.abs(v.speed) > 4.5) {
      this.camYaw = lerpAngle(this.camYaw, v.yaw + Math.PI, 1 - Math.exp(-3.4 * dt));
    }

    this.syncVehicleTransform(v);
    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;
    this.pYaw = v.yaw;
  }

  private onVehicleCrash(v: VehicleEntity, impact: number, worldHitX = 0, worldHitZ = 0): void {
    this.audio.playImpact(impact);
    this.emitParticles(v.x, v.y + 0.85, v.z, 'spark', Math.min(12, Math.round(5 + impact * 8)));
    this.cameraShake = Math.min(0.85, this.cameraShake + impact * 0.5);
    v.deformation = Math.min(1, v.deformation + impact * 0.22);
    v.health = Math.max(0, v.health - impact * 18);

    // Localized panel/zone crash deformation in the vehicle's own local frame!
    if (!v.damageZones) {
      v.damageZones = { front: 0, rear: 0, left: 0, right: 0, windows: 0 };
    }
    const z = v.damageZones;
    if (Math.hypot(worldHitX, worldHitZ) > 0.001) {
      const sinY = Math.sin(v.yaw);
      const cosY = Math.cos(v.yaw);
      const localFwd = worldHitX * sinY + worldHitZ * cosY;
      const localSide = worldHitX * cosY - worldHitZ * sinY;
      if (Math.abs(localFwd) >= Math.abs(localSide)) {
        if (localFwd >= 0) z.rear = Math.min(1, z.rear + impact * 0.42);
        else z.front = Math.min(1, z.front + impact * 0.46);
      } else {
        if (localSide >= 0) z.left = Math.min(1, z.left + impact * 0.4);
        else z.right = Math.min(1, z.right + impact * 0.4);
      }
    } else if (v.speed >= 0) {
      z.front = Math.min(1, z.front + impact * 0.42);
    } else {
      z.rear = Math.min(1, z.rear + impact * 0.38);
    }
    if (impact > 0.35) {
      z.windows = Math.min(1, z.windows + impact * 0.34);
    }

    if (impact > 0.48) {
      this.hitstopTimer = 0.036; // tactile 36ms impact hitstop
    }
    if (impact > 0.6 && this.wantedLevel === 0) {
      this.health = Math.max(10, this.health - impact * 8);
    }
  }

  private syncVehicleTransform(v: VehicleEntity): void {
    v.rig.group.position.set(v.x, v.y, v.z);
    v.rig.group.rotation.y = v.yaw;

    const dz = v.damageZones;
    const frontSag = dz ? dz.front * 0.09 : 0;
    const rearSag = dz ? dz.rear * 0.075 : 0;
    const sideTwist = dz ? (dz.right - dz.left) * 0.095 : 0;

    v.rig.bodyGroup.rotation.x = v.pitch + frontSag - rearSag;
    v.rig.bodyGroup.rotation.z = v.roll + sideTwist;
    // Suspension sag + subtle engine vibration for active player vehicle
    const damageSag = dz ? (dz.front + dz.rear + dz.left + dz.right) * 0.03 : 0;
    if (v === this.activeVehicle && !VEHICLE_SPECS[v.kind].isAir) {
      const vib = Math.sin(this.elapsed * 42) * 0.007 * (Math.abs(v.speed) < 2 ? 1 : 0.45);
      v.rig.bodyGroup.position.y = vib - damageSag;
    } else {
      v.rig.bodyGroup.position.y = -damageSag;
    }

    // Localized panel compression & wheel alignment camber offset (lightweight on iPhone XR!)
    if (dz && (dz.front > 0.04 || dz.rear > 0.04 || dz.left > 0.04 || dz.right > 0.04)) {
      const lenSquash = (dz.front + dz.rear) * 0.065;
      const widSquash = (dz.left + dz.right) * 0.055;
      v.rig.bodyGroup.scale.set(1 - widSquash, 1 - v.deformation * 0.04, 1 - lenSquash);
      // Slight wheel camber tilt on heavily crashed corners
      if (v.rig.frontWheelPivots.length >= 2) {
        v.rig.frontWheelPivots[0].rotation.z = dz.left * 0.24;
        v.rig.frontWheelPivots[1].rotation.z = -dz.right * 0.24;
      }
    } else if (v.deformation > 0.05) {
      v.rig.bodyGroup.scale.set(1 + v.deformation * 0.04, 1 - v.deformation * 0.04, 1 - v.deformation * 0.06);
    } else {
      v.rig.bodyGroup.scale.set(1, 1, 1);
    }
  }

  private updateTrafficAI(dt: number): void {
    const night = this.timeOfDay < 6.5 || this.timeOfDay > 18.5;
    for (const v of this.vehicles) {
      if (v === this.activeVehicle || v.isPoliceChopper) continue;
      if (!v.isTraffic && !(v.isPolice && this.wantedLevel === 0)) continue;
      if (v.routeIdx === undefined || v.routePt === undefined) continue;

      const route = TRAFFIC_ROUTES[v.routeIdx];
      const pt = route.points[v.routePt];
      const dx = pt[0] - v.x;
      const dz = pt[1] - v.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 6.5) {
        v.routePt = (v.routePt + 1) % route.points.length;
      }

      // Check traffic lights slightly ahead
      let mustStop = false;
      for (const tl of this.world.trafficLights) {
        if (Math.hypot(tl.x - v.x, tl.z - v.z) < 16) {
          const movingNS = Math.abs(Math.cos(v.yaw)) > 0.65;
          if ((movingNS && !this.nsGreen) || (!movingNS && this.nsGreen)) {
            mustStop = true;
          }
        }
      }

      const targetYaw = Math.atan2(dx, dz);
      v.yaw = lerpAngle(v.yaw, targetYaw, 1 - Math.exp(-3.6 * dt));
      const tSpeed = mustStop ? 0 : (v.speedTarget ?? 11);
      v.speed = THREE.MathUtils.damp(v.speed, tSpeed, 3.2, dt);

      v.x += Math.sin(v.yaw) * v.speed * dt;
      v.z += Math.cos(v.yaw) * v.speed * dt;
      v.y = surfaceHeightAt(v.x, v.z);
      v.headlights = night;
      const distPlayer = Math.hypot(v.x - this.px, v.z - this.pz);
      v.rig.group.visible = distPlayer < 260;
      if (distPlayer < 115) {
        v.rig.headlightMats.forEach((m) => m.color.set(night ? '#fff8db' : '#857d70'));
        v.rig.wheels.forEach((w) => { w.rotation.x += (v.speed / 0.4) * dt; });
        this.syncVehicleTransform(v);
      } else {
        v.rig.group.position.set(v.x, v.y, v.z);
        v.rig.group.rotation.y = v.yaw;
      }
    }
  }

  private updatePoliceAI(dt: number): void {
    // Handle brief dramatic arrest cutscene before transitioning to Busted screen
    if (this.arrestCutsceneTimer > 0) {
      this.arrestCutsceneTimer -= dt;
      this.arrestWarning = 'DETAINED — SC-PD TAKING CUSTODY';
      this.cameraShake = Math.max(this.cameraShake, 0.08);
      if (this.arrestCutsceneTimer <= 0) {
        this.mode = 'busted';
        this.arrestWarning = null;
        this.bustProgress = 0;
        this.audio.playChime('wanted');
        this.emitHud();
      }
      return;
    }

    const flash = Math.floor(this.elapsed * 9) % 2 === 0;
    let seenByAny = false;
    let nearestCop: VehicleEntity | null = null;
    let nearestCopDist = Infinity;
    let closeUnitCount = 0;
    let copIdx = 0;

    for (const v of this.vehicles) {
      if (!v.isPolice || v === this.activeVehicle) continue;

      if (this.wantedLevel > 0) {
        copIdx++;
        // Flash red/blue lightbar emissives
        if (v.rig.policeRedLight && v.rig.policeBlueLight) {
          v.rig.policeRedLight.color.set(flash ? '#ff2424' : '#3b0707');
          v.rig.policeBlueLight.color.set(!flash ? '#3b82f6' : '#0c1e42');
        }

        const dx = this.px - v.x;
        const dz = this.pz - v.z;
        const dist = Math.hypot(dx, dz);
        if (dist < nearestCopDist) {
          nearestCopDist = dist;
          nearestCop = v;
        }
        if (dist < 72) {
          seenByAny = true;
          this.lastSeenPos.x = this.px;
          this.lastSeenPos.z = this.pz;
        }
        if (dist < 9.5) closeUnitCount++;

        // Intercept / flanking coordination target (so cruisers surround cleanly instead of stacking!)
        const flankAngle = this.pYaw + (copIdx % 2 === 0 ? 1.15 : -1.15);
        const targetX = seenByAny
          ? this.px + (dist > 14 ? Math.sin(flankAngle) * 6 : 0)
          : this.lastSeenPos.x + Math.cos(this.elapsed * 0.4 + copIdx) * 14;
        const targetZ = seenByAny
          ? this.pz + (dist > 14 ? Math.cos(flankAngle) * 6 : 0)
          : this.lastSeenPos.z + Math.sin(this.elapsed * 0.4 + copIdx) * 14;

        if (dist < 210) {
          const tx = targetX - v.x;
          const tz = targetZ - v.z;
          const tYaw = Math.atan2(tx, tz);
          v.yaw = lerpAngle(v.yaw, tYaw, 1 - Math.exp(-3.4 * dt));
          const chaseSpeed = seenByAny ? 13 + this.wantedLevel * 3.6 : 9.5;
          const desired = dist < 5.5 ? 0 : chaseSpeed;
          v.speed = THREE.MathUtils.damp(v.speed, desired, 2.8, dt);
          const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
          const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
          const resolved = this.resolveBoxCollisions(nx, nz, 1.45, v.y + 0.9);
          v.x = resolved.x;
          v.z = resolved.z;
          v.y = surfaceHeightAt(v.x, v.z);
          this.syncVehicleTransform(v);
        }
      } else {
        if (v.rig.policeRedLight && v.rig.policeBlueLight) {
          v.rig.policeRedLight.color.set('#5c1212');
          v.rig.policeBlueLight.color.set('#142854');
        }
      }
    }

    // Drive 1 shared red/blue PointLight pair on the closest pursuing police cruiser
    if (this.sharedCopRed && this.sharedCopBlue) {
      if (this.wantedLevel > 0 && nearestCop && nearestCopDist < 75) {
        this.sharedCopRed.position.set(nearestCop.x - 0.65, nearestCop.y + 2.35, nearestCop.z);
        this.sharedCopBlue.position.set(nearestCop.x + 0.65, nearestCop.y + 2.35, nearestCop.z);
        this.sharedCopRed.intensity = flash ? 5.0 : 0;
        this.sharedCopBlue.intensity = !flash ? 5.0 : 0;
      } else {
        this.sharedCopRed.intensity = 0;
        this.sharedCopBlue.intensity = 0;
      }
    }

    // Police Helicopter spawns overhead at Wanted Level >= 3
    if (this.policeChopper) {
      const showChopper = this.wantedLevel >= 3;
      this.policeChopper.rig.group.visible = showChopper;
      if (showChopper) {
        const orbitA = this.elapsed * 0.65;
        const tx = this.px + Math.cos(orbitA) * 24;
        const tz = this.pz + Math.sin(orbitA) * 24;
        this.policeChopper.x = THREE.MathUtils.damp(this.policeChopper.x, tx, 2, dt);
        this.policeChopper.z = THREE.MathUtils.damp(this.policeChopper.z, tz, 2, dt);
        this.policeChopper.y = THREE.MathUtils.damp(this.policeChopper.y, this.py + 34, 2, dt);
        this.policeChopper.yaw = Math.atan2(this.px - this.policeChopper.x, this.pz - this.policeChopper.z);
        this.policeChopper.rig.mainRotor!.rotation.y += dt * 28;
        this.policeChopper.rig.tailRotor!.rotation.x += dt * 40;
        if (this.policeChopper.rig.searchLightCone) {
          (this.policeChopper.rig.searchLightCone.material as THREE.MeshBasicMaterial).opacity = 0.24;
        }
        this.syncVehicleTransform(this.policeChopper);
        seenByAny = true;
      }
    }

    // Fair, non-instant Arrest/Detainment Meter (contact alone NEVER triggers instant BUSTED!)
    const playerSpeed = this.activeVehicle ? Math.abs(this.activeVehicle.speed) : 0;
    const isPinnedSlow = !this.activeVehicle || playerSpeed < 2.4;
    if (this.wantedLevel > 0 && closeUnitCount > 0 && isPinnedSlow && nearestCopDist < 7.2) {
      const fillRate = (0.16 + closeUnitCount * 0.08) * (this.playerRagdollTimer > 0 ? 1.55 : 1.0);
      this.bustProgress = Math.min(1, this.bustProgress + fillRate * dt);
      this.policeState = 'arresting';
      this.arrestWarning = this.activeVehicle
        ? 'SC-PD Boxing You In — Break Free!'
        : 'SC-PD Closing In — Sprint or Evade!';
      if (this.bustProgress >= 1) {
        this.arrestCutsceneTimer = 1.45;
        this.showBanner('BUSTED', 'SC-PD Unit Taking Custody', '#ef4444');
        this.audio.playChime('wanted');
      }
    } else {
      this.bustProgress = Math.max(0, this.bustProgress - dt * 0.42);
      if (this.bustProgress < 0.05) {
        this.arrestWarning = null;
      }
      this.policeState = this.wantedLevel === 0 ? 'clear' : seenByAny ? 'pursuit' : 'search';
    }

    // Wanted cooldown / evasion mechanic
    this.isInSight = seenByAny;
    if (this.wantedLevel > 0) {
      if (seenByAny) {
        this.wantedHeat = Math.min(18, this.wantedHeat + dt * 1.4);
      } else {
        this.wantedHeat -= dt;
        if (this.wantedHeat <= 0) {
          this.wantedLevel = Math.max(0, this.wantedLevel - 1);
          this.wantedHeat = this.wantedLevel > 0 ? 12 : 0;
          if (this.wantedLevel === 0) {
            this.policeState = 'clear';
            this.bustProgress = 0;
            this.arrestWarning = null;
            this.audio.playChime('mission');
            this.showBanner('Wanted Cleared', 'Out of police sight', '#22c55e');
          }
        }
      }
    }
  }

  private updatePedestrians(dt: number): void {
    for (const p of this.peds) {
      if (p.ragdoll) {
        // Physics-driven ragdoll tumble, bounce & flailing limbs!
        p.ragTimer -= dt;
        p.ragVy -= 22 * dt;
        p.x += p.ragVx * dt;
        p.z += p.ragVz * dt;
        p.y += p.ragVy * dt;
        const gy = surfaceHeightAt(p.x, p.z);
        if (p.y <= gy + 0.15) {
          p.y = gy + 0.15;
          if (Math.abs(p.ragVy) > 2.2) {
            p.ragVy = Math.abs(p.ragVy) * 0.36;
          } else {
            p.ragVy = 0;
          }
          p.ragVx *= Math.exp(-5.2 * dt);
          p.ragVz *= Math.exp(-5.2 * dt);
          p.ragSpinX *= Math.exp(-5.0 * dt);
          p.ragSpinZ *= Math.exp(-5.0 * dt);
        }
        p.ragRotX += p.ragSpinX * dt;
        p.ragRotZ += p.ragSpinZ * dt;
        const flail = Math.min(1, Math.hypot(p.ragVx, p.ragVz) / 8 + Math.abs(p.ragVy) / 6);
        p.rig.group.position.set(p.x, p.y + 0.25, p.z);
        p.rig.group.rotation.set(p.ragRotX, p.yaw, p.ragRotZ);
        p.rig.leftArm.rotation.x = Math.sin(this.elapsed * 22 + p.phase) * 1.45 * flail;
        p.rig.rightArm.rotation.x = -Math.sin(this.elapsed * 22 + p.phase) * 1.45 * flail;
        p.rig.leftLeg.rotation.x = Math.cos(this.elapsed * 18 + p.phase) * 1.15 * flail;
        p.rig.rightLeg.rotation.x = -Math.cos(this.elapsed * 18 + p.phase) * 1.15 * flail;

        if (p.ragTimer <= 0) {
          // Respawn or recover cleanly upright
          p.ragdoll = false;
          p.hp = 100;
          p.ragRotX = 0;
          p.ragRotZ = 0;
          p.x = p.homeX;
          p.z = p.homeZ;
          p.rig.group.rotation.set(0, p.yaw, 0);
        }
        continue;
      }

      if (p.fleeTimer > 0) p.fleeTimer -= dt;
      // Smarter NPC avoidance: sidestep/flee approaching fast player vehicle!
      if (this.activeVehicle && Math.abs(this.activeVehicle.speed) > 4.5) {
        const dvx = p.x - this.activeVehicle.x;
        const dvz = p.z - this.activeVehicle.z;
        const dVeh = Math.hypot(dvx, dvz);
        if (dVeh < 9.5 && dVeh > 0.2) {
          p.fleeTimer = Math.max(p.fleeTimer, 1.8);
          p.x += (dvx / dVeh) * 3.8 * dt;
          p.z += (dvz / dVeh) * 3.8 * dt;
        }
      }
      const spd = p.fleeTimer > 0 ? p.speed * 2.25 : p.speed;
      if (p.axis === 'z') {
        p.z += p.dir * spd * dt;
        if (p.z > p.maxCoord) p.dir = -1;
        if (p.z < p.minCoord) p.dir = 1;
        p.yaw = p.dir > 0 ? 0 : Math.PI;
      } else {
        p.x += p.dir * spd * dt;
        if (p.x > p.maxCoord) p.dir = -1;
        if (p.x < p.minCoord) p.dir = 1;
        p.yaw = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      p.y = surfaceHeightAt(p.x, p.z);
      const pedDist = Math.hypot(p.x - this.px, p.z - this.pz);
      p.rig.group.visible = pedDist < 145;
      p.rig.group.position.set(p.x, p.y, p.z);
      p.rig.group.rotation.set(0, p.yaw, 0);
      if (pedDist < 95) {
        p.phase += dt * spd * 3.6;
        const sw = Math.sin(p.phase) * 0.52;
        if (p.skelMixer) {
          p.skelMixer.update(dt * (p.fleeTimer > 0 ? 1.85 : 1.0));
        } else {
          p.rig.leftLeg.rotation.x = sw;
          p.rig.rightLeg.rotation.x = -sw;
          p.rig.leftArm.rotation.x = -sw * 0.7;
          p.rig.rightArm.rotation.x = sw * 0.7;
        }
      }
    }
  }

  private updateWildlife(dt: number): void {
    for (const w of this.world.wildlife) {
      const a = this.elapsed * w.speed + w.phase;
      const wx = w.originX + Math.cos(a) * w.radius;
      const wz = w.originZ + Math.sin(a) * w.radius;
      const yaw = Math.atan2(-Math.sin(a), Math.cos(a));
      if (w.kind === 'seagull') {
        w.mesh.position.set(wx, 22 + Math.sin(a * 2.2) * 3, wz);
        w.mesh.rotation.y = yaw;
        const flap = Math.sin(this.elapsed * 9 + w.phase) * 0.45;
        const wl = w.mesh.getObjectByName('wl');
        const wr = w.mesh.getObjectByName('wr');
        if (wl && wr) {
          wl.rotation.z = flap;
          wr.rotation.z = -flap;
        }
      } else if (w.kind === 'gator') {
        w.mesh.position.set(wx, WATER_Y - 0.08, wz);
        w.mesh.rotation.y = yaw;
      } else {
        w.mesh.position.set(wx, groundHeightAt(wx, wz), wz);
        w.mesh.rotation.y = yaw;
      }
    }
  }

  private updateTrafficLights(dt: number): void {
    this.trafficCycleTimer += dt;
    if (this.trafficCycleTimer >= 9.0) {
      this.trafficCycleTimer = 0;
      this.nsGreen = !this.nsGreen;
      for (const tl of this.world.trafficLights) {
        tl.nsRed.color.set(this.nsGreen ? '#450a0a' : '#ef4444');
        tl.nsGreen.color.set(this.nsGreen ? '#22c55e' : '#14532d');
        tl.ewRed.color.set(this.nsGreen ? '#ef4444' : '#450a0a');
        tl.ewGreen.color.set(this.nsGreen ? '#14532d' : '#22c55e');
      }
    }
  }

  private updateAtmosphere(dt: number): void {
    // Advance day/night clock smoothly (1 full game day ~ 16 minutes)
    if (this.mode === 'playing') {
      this.timeOfDay = (this.timeOfDay + dt * 0.025) % 24;
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        const list: WeatherType[] = ['clear', 'clear', 'rain', 'fog', 'storm'];
        this.weather = list[Math.floor(Math.random() * list.length)];
        this.weatherTimer = 55 + Math.random() * 45;
      }
    }

    // Sun angle & color transitions
    const sunAngle = ((this.timeOfDay - 6) / 12) * Math.PI;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const nightFactor = THREE.MathUtils.clamp(-sunY * 2.5, 0, 1);
    const goldenFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.16) * 4.5, 0, 1);

    const sunDirX = sunX * 0.9;
    const sunDirY = Math.max(-0.4, sunY);
    this.world.sunLight.position.set(this.px + sunDirX * 140, Math.max(25, sunDirY * 160), this.pz - 110);
    this.world.sunLight.target.position.set(this.px, 0, this.pz);

    // Weather darkening & lightning
    const isStorm = this.weather === 'storm';
    const isRain = this.weather === 'rain';
    const isFog = this.weather === 'fog';
    if (isStorm && this.mode === 'playing') {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 11 + Math.random() * 14;
        this.lightningFlash = 1.0;
        this.audio.playThunder();
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.2);

    // Sky & fog colors
    if (nightFactor > 0.65) {
      _cTop.set('#0a1526');
      _cMid.set('#14253d');
      _cHor.set('#1e3148');
    } else if (goldenFactor > 0.35) {
      _cTop.set('#1f4e8c');
      _cMid.set('#7fa1c3');
      _cHor.set('#f4a261');
    } else {
      _cTop.set('#1d62a6');
      _cMid.set('#6cb4e8');
      _cHor.set('#cde6f7');
    }
    if (isStorm || isRain) {
      _cHor.lerp(_cFog.set('#475569'), 0.6);
      _cMid.lerp(_cFog.set('#334155'), 0.55);
      _cTop.lerp(_cFog.set('#1e293b'), 0.5);
    }

    this.world.skyMat.uniforms.uTopColor.value.copy(_cTop);
    this.world.skyMat.uniforms.uMidColor.value.copy(_cMid);
    this.world.skyMat.uniforms.uHorizonColor.value.copy(_cHor);
    this.world.skyMat.uniforms.uSunDir.value.set(sunDirX, Math.max(0.05, sunY), -0.55).normalize();
    this.world.skyMat.uniforms.uNightFactor.value = nightFactor;

    const fogDensity = isFog ? 0.0052 : isStorm ? 0.0032 : isRain ? 0.0023 : 0.00125;
    (this.scene.fog as THREE.FogExp2).color.copy(_cHor);
    (this.scene.fog as THREE.FogExp2).density = fogDensity;
    (this.scene.background as THREE.Color).copy(_cHor);

    // Balanced light intensities
    const weatherDim = isStorm ? 0.52 : isRain ? 0.68 : 1.0;
    this.world.sunLight.intensity = (0.35 + Math.max(0, sunY) * 1.9) * weatherDim + this.lightningFlash * 3.5;
    this.world.sunLight.color.set(goldenFactor > 0.3 ? '#ffc987' : nightFactor > 0.5 ? '#9bb8e8' : '#fff7e6');
    this.world.hemiLight.intensity = (0.4 + (1 - nightFactor) * 0.55) * weatherDim;

    // Dynamic wet-road reflections during rain/storms
    const targetWet = isStorm || isRain ? 1 : 0;
    this.wetBlend = dt > 0 ? THREE.MathUtils.damp(this.wetBlend, targetWet, 1.4, dt) : targetWet;
    const roadRough = THREE.MathUtils.lerp(0.78, 0.16, this.wetBlend);
    const roadMetal = THREE.MathUtils.lerp(0.08, 0.42, this.wetBlend);
    const roadEnv = THREE.MathUtils.lerp(1.15, 2.15, this.wetBlend);
    for (const m of this.world.roadMaterials) {
      m.roughness = roadRough;
      m.metalness = roadMetal;
      m.envMapIntensity = roadEnv;
    }
    this.world.oceanMat.roughness = THREE.MathUtils.lerp(0.11, 0.22, isStorm ? 1 : isRain ? 0.5 : 0);
    this.world.oceanMat.envMapIntensity = THREE.MathUtils.lerp(1.75, 1.35, nightFactor * 0.4);

    // Night emissive buildings & streetlights
    this.world.skyscraperMat.emissiveIntensity = nightFactor > 0.25 ? 0.88 : 0.12;
    this.world.streetBulbMat.color.set(nightFactor > 0.25 ? '#ffe7a3' : '#9ca3af');

    // Animate ocean ripples
    const waveSpeed = isStorm ? 0.055 : 0.03;
    this.textures.waterNormal.offset.x = (this.elapsed * waveSpeed) % 1;
    this.textures.waterNormal.offset.y = (this.elapsed * (waveSpeed * 0.68)) % 1;
  }

  private updateRain(dt: number): void {
    const show = this.weather === 'rain' || this.weather === 'storm';
    this.world.rainPoints.visible = show;
    if (!show) return;
    this.world.rainPoints.position.set(this.px, this.py, this.pz);
    const pos = this.world.rainPositions;
    const fall = this.weather === 'storm' ? 46 : 32;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] -= fall * dt;
      if (pos[i + 1] < -2) {
        pos[i + 1] = 44 + Math.random() * 6;
      }
    }
    this.world.rainPoints.geometry.attributes.position.needsUpdate = true;
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const t = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 9.5 * dt * (p.scale1 < p.scale0 ? 1 : -0.1);
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.scale0, p.scale1, t));
      p.mesh.material.opacity = 1 - t;
    }
  }

  private updateMissionsAndPickups(dt: number): void {
    // Random ambient cash drop collection
    if (this.cashDropActive && Math.hypot(this.px - this.cashDropPos.x, this.pz - this.cashDropPos.z) < 5.5) {
      this.cash += 750;
      this.audio.playChime('cash');
      this.showBanner('Cash Briefcase', '+$750 Found', '#22c55e');
      this.cashDropMesh.visible = false;
      this.cashDropActive = false;
      window.setTimeout(() => {
        if (!this.disposed) this.spawnCashDrop();
      }, 18000);
    }

    // Active Mission checkpoint & timer
    if (!this.activeMission) return;
    if (this.missionTimer !== null) {
      this.missionTimer -= dt;
      if (this.missionTimer <= 0) {
        this.showBanner('Mission Timed Out', 'Try again from Missions menu', '#ef4444');
        this.activeMission = null;
        this.missionTimer = null;
        this.world.missionMarker.visible = false;
        return;
      }
    }

    const d = Math.hypot(this.px - this.activeMission.targetX, this.pz - this.activeMission.targetZ);
    if (d <= this.activeMission.targetRadius) {
      const m = this.activeMission;
      this.cash += m.reward;
      if (!this.completedMissions.includes(m.id)) {
        this.completedMissions.push(m.id);
      }
      this.activeMission = null;
      this.missionTimer = null;
      this.world.missionMarker.visible = false;
      this.audio.playChime('mission');

      if (m.choice) {
        this.pendingChoice = {
          missionId: m.id,
          prompt: m.choice.prompt,
          options: m.choice.options,
        };
        this.mode = 'paused';
      } else {
        this.showBanner(`${m.title} Complete`, `+$${m.reward.toLocaleString()}`, '#22c55e');
        if (m.wantedOnReach) this.raiseWanted(m.wantedOnReach);
        this.saveGame('auto', 'Auto Save');
      }
      this.emitHud();
    }
  }

  private updateCamera(dt: number, speedNorm: number): void {
    const aiming = !this.activeVehicle && (this.isAiming || this.mobileInput.aim);

    // Interior / Cockpit & crisp First-Person ADS aiming mode
    if (this.cameraMode === 'cockpit') {
      if (this.activeVehicle) {
        const v = this.activeVehicle;
        const eyeY = v.kind === 'helicopter' ? v.y + 1.65 : v.kind === 'boat' ? v.y + 1.6 : v.kind === 'motorcycle' ? v.y + 1.38 : v.y + 1.24;
        const fwdOffset = v.kind === 'boat' ? 0.8 : v.kind === 'helicopter' ? 1.2 : 0.42;
        const cx = v.x + Math.sin(v.yaw) * fwdOffset;
        const cz = v.z + Math.cos(v.yaw) * fwdOffset;
        this.camera.position.set(cx, eyeY, cz);
        const lookDist = 30;
        const lx = v.x + Math.sin(v.yaw) * lookDist;
        const lz = v.z + Math.cos(v.yaw) * lookDist;
        this.camera.lookAt(lx, eyeY - 0.55 - v.pitch * 8, lz);
        this.playerRig.group.visible = false;
      } else {
        const eyeY = this.py + (this.isCrouching ? 1.22 : 1.68);
        const adsFwd = aiming ? 0.28 : 0.08;
        this.camera.position.set(
          this.px - Math.sin(this.camYaw) * adsFwd,
          eyeY,
          this.pz - Math.cos(this.camYaw) * adsFwd,
        );
        const lookX = this.px - Math.sin(this.camYaw) * Math.cos(this.camPitch) * 24;
        const lookY = eyeY - Math.sin(this.camPitch) * 24;
        const lookZ = this.pz - Math.cos(this.camYaw) * Math.cos(this.camPitch) * 24;
        this.camera.lookAt(lookX, lookY, lookZ);
        this.playerRig.group.visible = false;
      }
      const targetFov = this.activeVehicle
        ? 68 + speedNorm * 12
        : aiming
          ? (this.weaponId === 'sniper' ? 28 : 42)
          : 66;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, aiming ? 12 : 7, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (!this.activeVehicle && !this.playerRig.group.visible) {
      this.playerRig.group.visible = true;
    }

    const dist = this.activeVehicle ? (this.activeVehicle.kind === 'helicopter' ? 17 : 10.5 + speedNorm * 2.8) : aiming ? 3.8 : 6.8;
    const height = this.activeVehicle ? (this.activeVehicle.kind === 'helicopter' ? 7.2 : 3.9) : aiming ? 2.05 : 2.9;

    let tx = this.px + Math.sin(this.camYaw) * dist * Math.cos(this.camPitch);
    let ty = Math.max(surfaceHeightAt(this.px, this.pz) + 1.2, this.py + height + Math.sin(this.camPitch) * dist);
    let tz = this.pz + Math.cos(this.camYaw) * dist * Math.cos(this.camPitch);

    // v1.1 Camera Collision Pushback (prevents clipping inside buildings & hills!)
    const targetY = this.py + (this.activeVehicle ? 1.5 : 1.75);
    const steps = 4;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      const sxp = this.px + (tx - this.px) * f;
      const szp = this.pz + (tz - this.pz) * f;
      const syp = targetY + (ty - targetY) * f;
      let hitWall = false;
      for (let i = 0; i < STATIC_COLLIDERS.length; i++) {
        const b = STATIC_COLLIDERS[i];
        if (syp < b.height + 1.2 && sxp > b.minX - 0.6 && sxp < b.maxX + 0.6 && szp > b.minZ - 0.6 && szp < b.maxZ + 0.6) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        const safe = Math.max(0.28, (s - 1) / steps);
        tx = this.px + (tx - this.px) * safe;
        tz = this.pz + (tz - this.pz) * safe;
        break;
      }
    }
    ty = Math.max(ty, surfaceHeightAt(tx, tz) + 0.95);

    _v3.set(tx, ty, tz);
    this.camPos.lerp(_v3, 1 - Math.exp(-(aiming ? 14 : 9.5) * dt));

    // Decaying camera shake on heavy impacts & gunfire
    let sx = 0;
    let sy = 0;
    if (this.cameraShake > 0.01) {
      sx = (Math.random() - 0.5) * this.cameraShake * 1.1;
      sy = (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.cameraShake *= Math.exp(-8.5 * dt);
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    _v3b.set(this.px, targetY, this.pz);
    this.camLook.lerp(_v3b, 1 - Math.exp(-14 * dt));
    this.camera.lookAt(this.camLook);

    // Subtle FOV kick at high speed or scope zoom when aiming
    const targetFov = this.activeVehicle
      ? 58 + speedNorm * 14
      : aiming
        ? (this.weaponId === 'sniper' ? 32 : 44)
        : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, aiming ? 10 : 5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private resolveBoxCollisions(x: number, z: number, radius: number, actorY?: number): { x: number; z: number; hit: boolean } {
    let rx = x;
    let rz = z;
    let hit = false;
    for (const b of STATIC_COLLIDERS) {
      if (actorY !== undefined && actorY > b.height + 1.35) continue;
      const cx = Math.max(b.minX, Math.min(rx, b.maxX));
      const cz = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - cx;
      const dz = rz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        hit = true;
        if (d2 > 0.0001) {
          const d = Math.sqrt(d2);
          rx = cx + (dx / d) * radius;
          rz = cz + (dz / d) * radius;
        } else {
          // Push out toward nearest face instead of teleporting always left
          const dL = Math.abs(rx - b.minX);
          const dR = Math.abs(b.maxX - rx);
          const dT = Math.abs(rz - b.minZ);
          const dB = Math.abs(b.maxZ - rz);
          const minFace = Math.min(dL, dR, dT, dB);
          if (minFace === dL) rx = b.minX - radius;
          else if (minFace === dR) rx = b.maxX + radius;
          else if (minFace === dT) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
    return { x: rx, z: rz, hit };
  }

  private findActiveZone(): InteractiveZone | null {
    for (const z of INTERACTIVE_ZONES) {
      if (Math.hypot(this.px - z.x, this.pz - z.z) <= z.radius) return z;
    }
    return null;
  }

  private findInteractPrompt(): string | null {
    if (this.activeVehicle) return null;
    for (const v of this.vehicles) {
      if (v.isPoliceChopper) continue;
      if (Math.hypot(v.x - this.px, v.z - this.pz) < 6.2) {
        return `Enter ${VEHICLE_SPECS[v.kind].name}`;
      }
    }
    const z = this.findActiveZone();
    if (z) return z.label;
    return null;
  }

  private emitHud(): void {
    const blips: MinimapBlip[] = [];
    for (const v of this.vehicles) {
      if (v === this.activeVehicle || v.isPoliceChopper) continue;
      if (v.isPolice) {
        blips.push({ x: v.x, z: v.z, kind: 'police', color: this.wantedLevel > 0 ? '#ef4444' : '#3b82f6' });
      } else if (v.kind === 'boat') {
        blips.push({ x: v.x, z: v.z, kind: 'boat', color: '#06b6d4' });
      } else if (v.kind === 'helicopter') {
        blips.push({ x: v.x, z: v.z, kind: 'heli', color: '#eab308' });
      }
    }
    INTERACTIVE_ZONES.forEach((z) => {
      blips.push({ x: z.x, z: z.z, kind: 'zone', color: z.color, label: z.label });
    });
    if (this.cashDropActive) {
      blips.push({ x: this.cashDropPos.x, z: this.cashDropPos.z, kind: 'event', color: '#22c55e' });
    }
    if (this.activeMission) {
      blips.push({ x: this.activeMission.targetX, z: this.activeMission.targetZ, kind: 'mission', color: '#f59e0b' });
    }

    const activeZone = this.findActiveZone();
    const speedKmh = this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6) : 0;
    const gear = !this.activeVehicle ? 0 : this.activeVehicle.speed < -0.5 ? -1 : Math.min(6, Math.max(1, Math.ceil(speedKmh / 24)));

    this.onHudUpdate({
      mode: this.mode,
      protagonist: this.protagonist,
      cash: this.cash,
      health: Math.round(this.health),
      armor: Math.round(this.armor),
      stamina: Math.round(this.stamina),
      wantedLevel: this.wantedLevel,
      wantedCooldown: Math.max(0, Math.min(1, 1 - this.wantedHeat / 18)),
      isInSight: this.isInSight,
      policeState: this.policeState,
      bustProgress: Math.round(this.bustProgress * 100) / 100,
      arrestWarning: this.arrestWarning,
      district: getDistrictAt(this.px, this.pz),
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      inVehicle: Boolean(this.activeVehicle),
      vehicleName: this.activeVehicle ? VEHICLE_SPECS[this.activeVehicle.kind].name : '',
      vehicleKind: this.activeVehicle?.kind ?? null,
      vehicleHealth: this.activeVehicle ? Math.round((this.activeVehicle.health / this.activeVehicle.maxHealth) * 100) : 100,
      vehicleDamageZones: this.activeVehicle?.damageZones
        ? { ...this.activeVehicle.damageZones }
        : { front: 0, rear: 0, left: 0, right: 0, windows: 0 },
      speedKmh,
      gear,
      altitude: Math.max(0, Math.round(this.py - surfaceHeightAt(this.px, this.pz))),
      headlights: this.activeVehicle?.headlights ?? false,
      indicator: this.activeVehicle?.indicator ?? 'off',
      radioStation: this.settings.radioStation,
      isSwimming: this.isSwimming,
      isCrouching: this.isCrouching,
      isResting: this.isResting,
      interactPrompt: this.findInteractPrompt(),
      activeZone,
      activeMission: this.activeMission,
      missionDistance: this.activeMission ? Math.round(Math.hypot(this.activeMission.targetX - this.px, this.activeMission.targetZ - this.pz)) : 0,
      missionTimer: this.missionTimer !== null ? Math.max(0, Math.ceil(this.missionTimer)) : null,
      completedMissions: [...this.completedMissions],
      storyChoices: { ...this.storyChoices },
      pendingChoice: this.pendingChoice,
      dialogue: this.currentDialogue,
      banner: this.banner,
      playerPos: { x: this.px, z: this.pz, yaw: this.pYaw },
      blips,
      fps: Math.round(1 / Math.max(0.008, this.smoothDt)),
      resScale: Math.round(this.currentResScale * 100) / 100,
      characterStyles: this.characterStyles,
      vehicleStyle: this.vehicleStyle,
      ownedVehicles: [...this.ownedVehicles],
      unlockedHomes: [...this.unlockedHomes],
      settings: { ...this.settings },
      hasController: this.hasController,
      controllerName: this.controllerName,
      controllerRightStick: { ...this.controllerRightStick },
      saveToast: this.saveToast,
      travelLabel: this.travelLabel,
      weaponId: this.weaponId,
      ammo: this.weaponStats[this.weaponId].mag,
      reserveAmmo: this.weaponStats[this.weaponId].reserve,
      reloading: this.reloadTimer > 0,
      isAiming: this.isAiming || this.mobileInput.aim,
      ragdollActive: this.playerRagdollTimer > 0,
      weaponStats: {
        unarmed: { ...this.weaponStats.unarmed },
        pistol: { ...this.weaponStats.pistol },
        smg: { ...this.weaponStats.smg },
        shotgun: { ...this.weaponStats.shotgun },
        rifle: { ...this.weaponStats.rifle },
        sniper: { ...this.weaponStats.sniper },
        rpg: { ...this.weaponStats.rpg },
      },
      hitMarkerTimer: this.hitMarkerTimer,
      killCount: this.killCount,
      cameraMode: this.cameraMode,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutFrame) clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('gamepadconnected', this.handleGamepadChange);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.tracers.forEach((tr) => {
      tr.line.geometry.dispose();
      (tr.line.material as THREE.Material).dispose();
    });
    this.skidGeo?.dispose();
    this.skidMat?.dispose();
    this.fpGeo?.dispose();
    this.fpMat?.dispose();
    this.sandTrackMat?.dispose();
    this.rippleGeo?.dispose();
    this.rippleMat?.dispose();
    this.ripples.forEach((r) => (r.mesh.material as THREE.Material).dispose());
    this.world.streaming.clear();
    this.envRT?.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.world.sunLight.shadow.map?.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
