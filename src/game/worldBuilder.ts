import * as THREE from 'three';
import {
  BRIDGE_HALF_WIDTH,
  BRIDGE_X_END,
  BRIDGE_X_START,
  BRIDGE_Z,
  bridgeDeckHeightAt,
  BUILDINGS,
  GLB_INDUSTRIAL_SPOTS,
  GLB_SHOP_SPOTS,
  GLB_TOWER_SPOTS,
  GLB_VILLA_SPOTS,
  groundHeightAt,
  HOUSE_POS,
  INTERACTIVE_ZONES,
  MAYA_HOME_POS,
  ROAD_SEGMENTS,
  SHIPPING_CONTAINERS,
  TRAFFIC_LIGHT_POSITIONS,
  WATER_Y,
  WORLD_HALF,
} from './worldData';
import { TextureBundle } from './textures';
import { buildAircraftProp, buildAlligator, buildDeer, buildSeagull } from './models';
import {
  clonePackagedModel,
  loadPackagedModel,
  normalizeToHeight,
  upgradePropMaterials,
} from './gltfLoader';
import { WorldStreamingManager } from './worldStreaming';

export interface TrafficLightNode {
  x: number;
  z: number;
  nsRed: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
  ewRed: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
}

export interface WildlifeActor {
  kind: 'seagull' | 'gator' | 'deer';
  mesh: THREE.Group;
  originX: number;
  originZ: number;
  radius: number;
  speed: number;
  phase: number;
}

export interface WorldHandles {
  skyMat: THREE.ShaderMaterial;
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshStandardMaterial;
  oceanUniforms: { uTime: { value: number }; uStorm: { value: number } };
  streaming: WorldStreamingManager;
  streetBulbMat: THREE.MeshBasicMaterial;
  skyscraperMat: THREE.MeshStandardMaterial;
  roadMaterials: THREE.MeshStandardMaterial[];
  lighthouseBeam: THREE.Object3D;
  trafficLights: TrafficLightNode[];
  wildlife: WildlifeActor[];
  missionMarker: THREE.Group;
  zoneRings: THREE.Mesh[];
  rainPoints: THREE.Points;
  rainPositions: Float32Array;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  clouds: THREE.Group;
  bobbingProps: { mesh: THREE.Object3D; baseY: number; phase: number; x: number; z: number }[];
  swayFoliage: { mesh: THREE.Object3D; baseRotZ: number; baseRotX: number; phase: number }[];
}

export function buildCoastalWorld(
  scene: THREE.Scene,
  textures: TextureBundle,
  isSoftwareGl: boolean,
): WorldHandles {
  const streaming = new WorldStreamingManager();

  // 1. Dynamic Sky Dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#1d4e89') },
      uMidColor: { value: new THREE.Color('#7db4d8') },
      uHorizonColor: { value: new THREE.Color('#f7c58c') },
      uSunDir: { value: new THREE.Vector3(0.7, 0.25, -0.6).normalize() },
      uSunColor: { value: new THREE.Color('#ffe2a8') },
      uNightFactor: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 220.0) * 1.35 * (1.0 - uNightFactor * 0.7);
        col += uSunColor * pow(sunDot, 8.0) * 0.25;
        // Subtle crisp stars at night
        if (uNightFactor > 0.25 && h > 0.14) {
          float s = fract(sin(dot(floor(dir.xz * 260.0), vec2(12.9898, 78.233))) * 43758.5453);
          if (s > 0.9965) {
            col += vec3(0.9, 0.95, 1.0) * uNightFactor * smoothstep(0.14, 0.5, h);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 16), skyMat);
  scene.add(skyDome);

  // 2. Three-Point Warm/Cool Lighting Rig
  const hemiLight = new THREE.HemisphereLight('#8cc8f5', '#6b5c49', 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffd7a1', 2.15);
  sunLight.position.set(160, 120, -140);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 420;
    const d = 110;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.04;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight('#7bb3e0', 0.55);
  rimLight.position.set(-140, 80, 120);
  scene.add(rimLight);

  // 3. Sculpted Vertex-Colored Terrain Mesh (expanded 1.5km coastal state)
  const segs = 148;
  const terrainSize = WORLD_HALF * 2.15;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    if (y < -0.6) {
      cTmp.set('#1f4c5e'); // seafloor sand
    } else if (y < 0.7 && x > 110) {
      cTmp.set('#e2cca0'); // sunny beach sand
    } else if (x > 265 && y < 1.1) {
      cTmp.set('#dec89b'); // island shoreline (Marina & Palm Key South)
    } else if (x < -165 && z > 155) {
      cTmp.set('#445234'); // bayou moss/mud
    } else if (x < -190 && z < -225) {
      cTmp.set(y > 9 ? '#6b6a52' : y > 5 ? '#3a5f32' : '#4a703b'); // canyon bluffs & pine ridge hills
    } else if (x > -135 && x < 105 && z > -205 && z < 400) {
      cTmp.set('#6c716f'); // urban / docks concrete base
    } else if (z < -230 && x > -150 && x < 145) {
      cTmp.set('#5e724d'); // airport grass verge
    } else {
      cTmp.set('#587d47'); // suburban lawn / estates / coastal park
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    map: textures.grass,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 4. Vast Horizon Ocean Surface with GPU animated wave displacement (synced with waveHeightAt!)
  const oceanUniforms = {
    uTime: { value: 0 },
    uStorm: { value: 0 },
  };
  const oceanGeo = new THREE.PlaneGeometry(3600, 3600, 64, 64);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: '#0b6e8a',
    roughness: 0.14,
    metalness: 0.48,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    envMapIntensity: 1.65,
    transparent: true,
    opacity: 0.9,
  });
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.uniforms.uStorm = oceanUniforms.uStorm;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uStorm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wAmp = 0.22 + uStorm * 0.34;
        float w1 = sin(transformed.x * 0.085 + uTime * 1.45) * cos(transformed.z * 0.065 + uTime * 1.15);
        float w2 = sin((transformed.x - transformed.z) * 0.14 - uTime * 1.85) * 0.45;
        transformed.y += (w1 + w2) * wAmp;`,
      );
  };
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = WATER_Y;
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // 5. Road Network (asphalt bump + dynamic wet-road reflections)
  const roadMaterials: THREE.MeshStandardMaterial[] = [];
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road,
    roughnessMap: textures.roadRoughness,
    bumpMap: textures.roadBump,
    bumpScale: 0.04,
    roughness: 0.78,
    metalness: 0.08,
    envMapIntensity: 1.35,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  roadMaterials.push(roadMat);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.88,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  ROAD_SEGMENTS.forEach((seg) => {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.sqrt(dx * dx + dz * dz);
    const midX = (seg.x1 + seg.x2) * 0.5;
    const midZ = (seg.z1 + seg.z2) * 0.5;
    const yaw = Math.atan2(dx, dz);

    const rTex = textures.road.clone();
    rTex.needsUpdate = true;
    rTex.wrapS = THREE.RepeatWrapping;
    rTex.wrapT = THREE.RepeatWrapping;
    rTex.repeat.set(1, Math.max(1, len / 18));
    rTex.colorSpace = THREE.SRGBColorSpace;
    const segMat = roadMat.clone();
    segMat.map = rTex;
    roadMaterials.push(segMat);

    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(seg.width, len + seg.width * 0.5), segMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.rotation.z = -yaw;
    roadMesh.position.set(midX, 1.28, midZ);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Concrete sidewalk aprons on urban avenues
    if (!seg.isHighway || seg.x1 > -130) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(seg.width + 5.2, len + seg.width * 0.6), sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.rotation.z = -yaw;
      sw.position.set(midX, 1.24, midZ);
      sw.receiveShadow = true;
      scene.add(sw);
    }
  });

  // 6. Solis Bay Arched Highway Bridge (connects Mainland x=145 to Marina Island x=275)
  const bridgeGroup = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78, metalness: 0.08 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.68 });
  const bridgeSteps = 26;
  const spanLen = BRIDGE_X_END - BRIDGE_X_START;
  const stepLen = spanLen / bridgeSteps;
  for (let i = 0; i < bridgeSteps; i++) {
    const x0 = BRIDGE_X_START + i * stepLen;
    const x1 = x0 + stepLen;
    const xm = (x0 + x1) * 0.5;
    const y0 = bridgeDeckHeightAt(x0, BRIDGE_Z) ?? 1.2;
    const y1 = bridgeDeckHeightAt(x1, BRIDGE_Z) ?? 1.2;
    const ym = (y0 + y1) * 0.5;
    const slope = Math.atan2(y1 - y0, stepLen);
    const actualLen = Math.hypot(stepLen, y1 - y0) + 0.3;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(actualLen, 0.85, BRIDGE_HALF_WIDTH * 2), roadMat);
    deck.position.set(xm, ym - 0.38, BRIDGE_Z);
    deck.rotation.z = slope;
    deck.receiveShadow = true;
    deck.castShadow = true;
    bridgeGroup.add(deck);

    // Guard rails
    [-BRIDGE_HALF_WIDTH + 0.35, BRIDGE_HALF_WIDTH - 0.35].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(actualLen, 1.05, 0.5), concreteMat);
      rail.position.set(xm, ym + 0.45, BRIDGE_Z + rz);
      rail.rotation.z = slope;
      bridgeGroup.add(rail);
    });

    // Support piers every 5 segments
    if (i > 2 && i < bridgeSteps - 2 && i % 5 === 0) {
      [-5.5, 5.5].forEach((pz) => {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, ym + 5.5, 8), concreteMat);
        pier.position.set(xm, (ym - 5.5) * 0.5, BRIDGE_Z + pz);
        bridgeGroup.add(pier);
      });
    }
  }
  // Twin dramatic suspension-style arches over the middle bay
  [-BRIDGE_HALF_WIDTH + 0.4, BRIDGE_HALF_WIDTH - 0.4].forEach((az) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(BRIDGE_X_START + 18, 4.0, BRIDGE_Z + az),
      new THREE.Vector3((BRIDGE_X_START + BRIDGE_X_END) * 0.5, 29.0, BRIDGE_Z + az),
      new THREE.Vector3(BRIDGE_X_END - 18, 4.0, BRIDGE_Z + az),
    ]);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.72, 8, false), steelMat);
    arch.castShadow = true;
    bridgeGroup.add(arch);
  });
  scene.add(bridgeGroup);

  // 7. Solaris Airport Runway + Control Tower + Parked Prop Aircraft
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(255, 26),
    new THREE.MeshStandardMaterial({ map: textures.tarmac, roughness: 0.85 }),
  );
  runway.rotation.x = -Math.PI / 2;
  runway.rotation.z = Math.PI / 2;
  runway.position.set(-2, 1.29, -315);
  runway.receiveShadow = true;
  scene.add(runway);

  // Airport Control Tower
  const tower = new THREE.Group();
  const twBase = new THREE.Mesh(new THREE.BoxGeometry(8, 22, 8), concreteMat);
  twBase.position.y = 11;
  twBase.castShadow = true;
  const twGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 5.2, 4.5, 8),
    new THREE.MeshStandardMaterial({ color: '#1e3a52', metalness: 0.5, roughness: 0.15 }),
  );
  twGlass.position.y = 24.2;
  const twRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 1.2, 8), steelMat);
  twRoof.position.y = 26.8;
  tower.add(twBase, twGlass, twRoof);
  tower.position.set(34, 1.2, -252);
  scene.add(tower);

  const parkedPlane = buildAircraftProp();
  parkedPlane.position.set(-88, 1.25, -345);
  parkedPlane.rotation.y = Math.PI * 0.48;
  scene.add(parkedPlane);

  // 8. Buildings (composite multi-tier structures)
  const skyscraperMat = new THREE.MeshStandardMaterial({
    map: textures.skyscraperGlass,
    emissiveMap: textures.skyscraperNight,
    emissive: new THREE.Color('#ffe8bf'),
    emissiveIntensity: 0.14,
    metalness: 0.86,
    roughness: 0.14,
    envMapIntensity: 1.75,
  });

  BUILDINGS.forEach((b) => {
    // Skip solid shells for Club Mirage, Palms Diner & Maya's Marina Villa (built as full walk-in interiors below!)
    if (
      (b.x === 66 && b.z === -132) ||
      (b.x === -152 && b.z === -32) ||
      (b.x === MAYA_HOME_POS.x && b.z === MAYA_HOME_POS.z)
    ) {
      return;
    }

    const baseY = Math.max(1.2, groundHeightAt(b.x, b.z));
    const g = new THREE.Group();
    const detailGroup = new THREE.Group();
    g.position.set(b.x, baseY, b.z);

    if (b.style === 'skyscraper') {
      const m = skyscraperMat.clone();
      m.color.set(b.color).lerp(new THREE.Color('#ffffff'), 0.55);
      const main = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h * 0.72, b.d), m);
      main.position.y = b.h * 0.36;
      main.castShadow = true;
      main.receiveShadow = true;
      g.add(main);

      // Upper setback tier
      const top = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, b.h * 0.28, b.d * 0.72), m);
      top.position.y = b.h * 0.72 + b.h * 0.14;
      top.castShadow = true;
      g.add(top);

      // Crown accent ring + antenna mast (LOD 0 detail)
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.74, 1.4, b.d * 0.74),
        new THREE.MeshStandardMaterial({ color: b.accent ?? '#f59e0b', emissive: b.accent ?? '#f59e0b', emissiveIntensity: 0.35, roughness: 0.3 }),
      );
      crown.position.y = b.h + 0.4;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 16, 6), steelMat);
      mast.position.y = b.h + 8;
      detailGroup.add(crown, mast);
      g.add(detailGroup);
    } else if (b.style === 'deco' || b.style === 'hotel') {
      const wallMat = new THREE.MeshStandardMaterial({
        map: textures.decoHotel,
        color: b.color,
        roughness: 0.62,
        metalness: 0.08,
      });
      const main = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat);
      main.position.y = b.h * 0.5;
      main.castShadow = true;
      main.receiveShadow = true;
      g.add(main);

      // Parapet cap & colorful Art Deco sign fin
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 1.2, 1.4, b.d + 1.2),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }),
      );
      cap.position.y = b.h + 0.6;
      const neonFin = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 6.5, b.d * 0.45),
        new THREE.MeshStandardMaterial({
          color: b.accent ?? '#f97316',
          emissive: b.accent ?? '#f97316',
          emissiveIntensity: 0.7,
          roughness: 0.25,
        }),
      );
      neonFin.position.set(b.w * 0.5 + 0.35, b.h * 0.72, 0);
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.55, b.d * 0.68),
        new THREE.MeshStandardMaterial({ color: b.accent ?? '#14b8a6', roughness: 0.4 }),
      );
      awning.position.set(b.w * 0.5 + 1.4, 4.2, 0);
      detailGroup.add(cap, neonFin, awning);
      g.add(detailGroup);
    } else if (b.style === 'house') {
      const wallMat = new THREE.MeshStandardMaterial({
        map: textures.residentialWall,
        color: b.color,
        roughness: 0.82,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat);
      base.position.y = b.h * 0.5;
      base.castShadow = true;
      base.receiveShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.76, 4.2, 4),
        new THREE.MeshStandardMaterial({ color: b.accent ?? '#b45309', roughness: 0.8 }),
      );
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
      roof.position.y = b.h + 2.05;
      roof.castShadow = true;
      g.add(base, roof);
    } else {
      const mat = new THREE.MeshStandardMaterial({
        map: b.style === 'industrial' ? textures.industrialMetal : textures.residentialWall,
        color: b.color,
        roughness: 0.7,
        metalness: b.style === 'industrial' ? 0.38 : 0.08,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
      base.position.y = b.h * 0.5;
      base.castShadow = true;
      base.receiveShadow = true;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.6, 1.1, b.d + 0.6),
        new THREE.MeshStandardMaterial({ color: b.accent ?? '#f59e0b', roughness: 0.4 }),
      );
      trim.position.y = b.h + 0.3;
      g.add(base, trim);
    }

    scene.add(g);
    streaming.register({
      object: g,
      x: b.x,
      y: baseY + b.h * 0.5,
      z: b.z,
      radius: Math.max(b.w, b.h, b.d) * 0.72,
      kind: 'building',
      detailGroup: detailGroup.children.length > 0 ? detailGroup : undefined,
    });
    if (b.h >= 24) {
      streaming.addOccluder({
        minX: b.x - b.w * 0.5,
        maxX: b.x + b.w * 0.5,
        minZ: b.z - b.d * 0.5,
        maxZ: b.z + b.d * 0.5,
        height: b.h,
      });
    }
  });

  // 8b. CASA SOLIS — Full Walk-In Luxury Oceanfront House (Living Room, Kitchen, Bedroom, Armory & Pool!)
  const casa = new THREE.Group();
  const casaBaseY = Math.max(1.2, groundHeightAt(HOUSE_POS.x, HOUSE_POS.z));
  casa.position.set(HOUSE_POS.x, casaBaseY, HOUSE_POS.z);

  const stuccoMat = new THREE.MeshStandardMaterial({ color: '#f8f5ef', roughness: 0.62, metalness: 0.04 });
  const cedarMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.72, metalness: 0.05 });
  const marbleMat = new THREE.MeshStandardMaterial({ map: textures.marbleDeck, roughness: 0.28, metalness: 0.08 });
  const hardwoodMat = new THREE.MeshStandardMaterial({ map: textures.hardwood, roughness: 0.42, metalness: 0.05 });
  const casaGlassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    metalness: 0.35,
    roughness: 0.08,
    transparent: true,
    opacity: 0.36,
    envMapIntensity: 1.75,
  });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: '#ffedd5' });
  const poolMat = new THREE.MeshStandardMaterial({
    map: textures.poolTile,
    color: '#06b6d4',
    emissive: '#0891b2',
    emissiveIntensity: 0.38,
    roughness: 0.12,
    metalness: 0.24,
  });

  // Travertine marble estate pad & driveway apron
  const pad = new THREE.Mesh(new THREE.BoxGeometry(52, 0.28, 46), marbleMat);
  pad.position.set(4, 0.14, 0);
  pad.receiveShadow = true;
  casa.add(pad);

  // Interior hardwood floor spanning the walk-in open-plan ground level
  const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.08, 22.8), hardwoodMat);
  interiorFloor.position.set(-6.5, 0.3, 0);
  interiorFloor.receiveShadow = true;
  casa.add(interiorFloor);

  // Open-plan structural walls (back + north + south — entire EAST poolside stays wide open to walk straight in!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.6, 24), stuccoMat);
  backWall.position.set(-15.2, 2.55, 0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(18, 4.6, 1.4), stuccoMat);
  northWall.position.set(-6.8, 2.55, -11.4);
  northWall.castShadow = true;
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(18, 4.6, 1.4), stuccoMat);
  southWall.position.set(-6.8, 2.55, 11.4);
  southWall.castShadow = true;
  casa.add(backWall, northWall, southWall);

  // Cantilevered upper floor overhanging the walk-in glass patio
  const upperVol = new THREE.Mesh(new THREE.BoxGeometry(21, 4.2, 24.4), stuccoMat);
  upperVol.position.set(-5.0, 6.9, 0);
  upperVol.castShadow = true;
  upperVol.receiveShadow = true;
  casa.add(upperVol);

  // Cedar wood soffit ceiling + warm interior recessed light strips
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(20, 0.22, 22.4), cedarMat);
  soffit.position.set(-5.0, 4.72, 0);
  const lightStripA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 18), warmGlowMat);
  lightStripA.position.set(-1.0, 4.58, 0);
  const lightStripB = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 18), warmGlowMat);
  lightStripB.position.set(-9.5, 4.58, 0);
  casa.add(soffit, lightStripA, lightStripB);

  // Upper glass windows & balcony rail
  const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 18), casaGlassMat);
  upperGlass.position.set(5.55, 6.9, 0);
  const balRail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.0, 22), casaGlassMat);
  balRail.position.set(7.4, 5.2, 0);
  const balDeck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 24), marbleMat);
  balDeck.position.set(6.2, 4.7, 0);
  casa.add(upperGlass, balRail, balDeck);

  // LIVING ROOM: woven rug, media wall + glowing wide TV, cedar coffee table
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.04, 7.6),
    new THREE.MeshStandardMaterial({ color: '#d6cbb8', roughness: 0.95 }),
  );
  rug.position.set(-8.2, 0.35, -3.5);
  const tvCredenza = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 5.8), cedarMat);
  tvCredenza.position.set(-13.8, 0.72, -3.5);
  const tvScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 2.1, 4.4),
    new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#38bdf8', emissiveIntensity: 0.55, roughness: 0.15 }),
  );
  tvScreen.position.set(-14.2, 2.45, -3.5);
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 5.2), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 }));
  sofaBase.position.set(-6.5, 0.62, -3.5);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 5.2), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 }));
  sofaBack.position.set(-5.6, 0.96, -3.5);
  const coffeeTbl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 2.8), cedarMat);
  coffeeTbl.position.set(-9.4, 0.55, -3.5);
  casa.add(rug, tvCredenza, tvScreen, sofaBase, sofaBack, coffeeTbl);

  // KITCHEN ISLAND & BAR STOOLS (north interior zone)
  const island = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 2.0), marbleMat);
  island.position.set(-8.2, 0.88, 6.2);
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.1, 1.4), cedarMat);
  cabinet.position.set(-13.7, 0.85, 6.5);
  cabinet.rotation.y = Math.PI / 2;
  casa.add(island, cabinet);
  for (let s = 0; s < 3; s++) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.82, 8), steelMat);
    stool.position.set(-9.6 + s * 1.4, 0.72, 4.6);
    casa.add(stool);
  }

  // BEDROOM SUITE (south-back alcove with platform bed & warm bedside lamp)
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 2.8), cedarMat);
  bedFrame.position.set(-11.2, 0.55, -8.5);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.35, 2.5), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 }));
  mattress.position.set(-11.2, 0.92, -8.5);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.45, 8), warmGlowMat);
  lampShade.position.set(-13.4, 1.35, -9.8);
  casa.add(bedFrame, mattress, lampShade);

  // Glowing Tactical Weapon Locker Rack (all 7 weapons restocked right inside!)
  const lockerCab = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 2.6, 3.4),
    new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.72, roughness: 0.3 }),
  );
  lockerCab.position.set(-1.6, 1.6, 8.2);
  const lockerGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 2.05, 2.7),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
  );
  lockerGlow.position.set(-0.9, 1.6, 8.2);
  casa.add(lockerCab, lockerGlow);

  // Turquoise Infinity Swimming Pool + coping edge
  const pool = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.14, 15.5), poolMat);
  pool.position.set(10.5, 0.28, 1.0);
  const poolLip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, 16.6), stuccoMat);
  poolLip.position.set(10.5, 0.2, 1.0);
  casa.add(poolLip, pool);

  // Casa Solis warm neon accent entrance sign
  const signBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.45, 6.2),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
  );
  signBar.position.set(5.55, 4.95, 0);
  casa.add(signBar);

  // Bathroom partition wall (matches STATIC_COLLIDERS exactly, wide doorway south of z=-6!)
  const bathPart = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.4, 4.6), stuccoMat);
  bathPart.position.set(-7.85, 2.5, -8.3);
  bathPart.castShadow = true;
  casa.add(bathPart);

  // Subtle estate perimeter hedge
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#1f5e3b', roughness: 0.9 });
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(50, 1.4, 1.4), hedgeMat);
  h1.position.set(4, 0.85, -22);
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(50, 1.4, 1.4), hedgeMat);
  h2.position.set(4, 0.85, 22);
  casa.add(h1, h2);

  scene.add(casa);
  streaming.register({
    object: casa,
    x: HOUSE_POS.x,
    y: casaBaseY + 4,
    z: HOUSE_POS.z,
    radius: 38,
    kind: 'building',
    alwaysVisible: true,
  });

  // 8b2. MAYA'S HOME — Marina Villa (distinct Mediterranean / Art-Deco Bay Terrace Residence!)
  const mayaVilla = new THREE.Group();
  const mayaBaseY = Math.max(1.2, groundHeightAt(MAYA_HOME_POS.x, MAYA_HOME_POS.z));
  mayaVilla.position.set(MAYA_HOME_POS.x, mayaBaseY, MAYA_HOME_POS.z);

  const creamStucco = new THREE.MeshStandardMaterial({ color: '#fdf2e9', roughness: 0.65, metalness: 0.03 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#c25a3c', roughness: 0.72, metalness: 0.04 });
  const tealTrimMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.35, metalness: 0.25 });
  const mayaPad = new THREE.Mesh(new THREE.BoxGeometry(44, 0.28, 38), marbleMat);
  mayaPad.position.set(-4, 0.14, 0);
  mayaPad.receiveShadow = true;
  const mayaFloor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.08, 22), hardwoodMat);
  mayaFloor.position.set(1.5, 0.3, 0);
  mayaFloor.receiveShadow = true;
  mayaVilla.add(mayaPad, mayaFloor);

  // Structural walls (back east + north + south; front west facing Marina Road stays wide open!)
  const mvBack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 4.6, 24), creamStucco);
  mvBack.position.set(13.4, 2.55, 0);
  mvBack.castShadow = true;
  mvBack.receiveShadow = true;
  const mvNorth = new THREE.Mesh(new THREE.BoxGeometry(25.2, 4.6, 1.5), creamStucco);
  mvNorth.position.set(1.5, 2.55, -11.2);
  mvNorth.castShadow = true;
  const mvSouth = new THREE.Mesh(new THREE.BoxGeometry(25.2, 4.6, 1.5), creamStucco);
  mvSouth.position.set(1.5, 2.55, 11.2);
  mvSouth.castShadow = true;
  // Bedroom/Bathroom suite partition (matches STATIC_COLLIDERS!)
  const mvPart = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.3, 6.2), creamStucco);
  mvPart.position.set(2.85, 2.45, -7.3);
  mayaVilla.add(mvBack, mvNorth, mvSouth, mvPart);

  // Second floor Art-Deco terrace volume + terracotta cornice + aqua neon trim
  const mvUpper = new THREE.Mesh(new THREE.BoxGeometry(22, 4.1, 24.8), creamStucco);
  mvUpper.position.set(2.5, 6.8, 0);
  mvUpper.castShadow = true;
  const mvRoofCap = new THREE.Mesh(new THREE.BoxGeometry(24.2, 1.2, 26.8), terracottaMat);
  mvRoofCap.position.set(2.5, 9.2, 0);
  const mvGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 10), new THREE.MeshBasicMaterial({ color: '#14b8a6' }));
  mvGlow.position.set(-8.6, 4.85, 0);
  const mvRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 22), casaGlassMat);
  mvRail.position.set(-10.2, 5.2, 0);
  const mvTerrace = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 24.2), marbleMat);
  mvTerrace.position.set(-9.4, 4.68, 0);
  mayaVilla.add(mvUpper, mvRoofCap, mvGlow, mvRail, mvTerrace);

  // Recessed warm ceiling strips inside Maya's Villa
  const mvLightA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 18), warmGlowMat);
  mvLightA.position.set(-3.5, 4.55, 0);
  const mvLightB = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 18), warmGlowMat);
  mvLightB.position.set(6.8, 4.55, 0);
  mayaVilla.add(mvLightA, mvLightB);

  // Kitchen bar counter inside Maya's Villa (matches STATIC_COLLIDERS!)
  const mvBar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.15, 1.7), tealTrimMat);
  mvBar.position.set(7.0, 0.88, 5.1);
  mayaVilla.add(mvBar);

  // Coastal plunge pool on Maya's south-west terrace
  const mvPoolLip = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.22, 10.5), creamStucco);
  mvPoolLip.position.set(-14.5, 0.2, 11.5);
  const mvPool = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.16, 9.2), poolMat);
  mvPool.position.set(-14.5, 0.28, 11.5);
  mayaVilla.add(mvPoolLip, mvPool);

  scene.add(mayaVilla);
  streaming.register({
    object: mayaVilla,
    x: MAYA_HOME_POS.x,
    y: mayaBaseY + 4.5,
    z: MAYA_HOME_POS.z,
    radius: 36,
    kind: 'building',
    alwaysVisible: true,
  });

  // 8c. WALK-IN INTERIOR: Club Mirage (Sunset Deco Strip, x=66, z=-132, wide open facing east +X)
  const mirage = new THREE.Group();
  const mBaseY = Math.max(1.2, groundHeightAt(66, -132));
  mirage.position.set(66, mBaseY, -132);
  const mirageWallMat = new THREE.MeshStandardMaterial({ color: '#1e1b2e', roughness: 0.52, metalness: 0.35 });
  const neonPurple = new THREE.MeshBasicMaterial({ color: '#c084fc' });
  const neonCyan = new THREE.MeshBasicMaterial({ color: '#22d3ee' });

  const mFloor = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.25, 32),
    new THREE.MeshStandardMaterial({ color: '#0f0c1d', roughness: 0.14, metalness: 0.72 }),
  );
  mFloor.position.y = 0.12;
  const mRoof = new THREE.Mesh(
    new THREE.BoxGeometry(22, 16, 32),
    new THREE.MeshStandardMaterial({ map: textures.decoHotel, color: '#f4c7ab', roughness: 0.6 }),
  );
  mRoof.position.y = 14;
  const mBack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 32), mirageWallMat);
  mBack.position.set(-10.5, 3.1, 0);
  const mNorth = new THREE.Mesh(new THREE.BoxGeometry(22, 6.2, 1.6), mirageWallMat);
  mNorth.position.set(0, 3.1, -15.2);
  const mSouth = new THREE.Mesh(new THREE.BoxGeometry(22, 6.2, 1.6), mirageWallMat);
  mSouth.position.set(0, 3.1, 15.2);
  // Dancefloor neon strips, DJ booth & bar counter
  const danceGrid = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 12), neonPurple);
  danceGrid.position.set(1.5, 0.26, 0);
  const danceInner = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.09, 10.6), new THREE.MeshStandardMaterial({ color: '#18102b', roughness: 0.12, metalness: 0.85 }));
  danceInner.position.set(1.5, 0.26, 0);
  const djBooth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 5.2), new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.3, metalness: 0.7 }));
  djBooth.position.set(-7.6, 0.95, 0);
  const djGlow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 4.4), neonCyan);
  djGlow.position.set(-6.45, 1.1, 0);
  const barCounter = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.25, 1.6), new THREE.MeshStandardMaterial({ color: '#2e1065', roughness: 0.28, metalness: 0.5 }));
  barCounter.position.set(-1.5, 0.8, -11.5);
  const mirageSign = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 14), neonPurple);
  mirageSign.position.set(11.1, 6.4, 0);
  mirage.add(mFloor, mRoof, mBack, mNorth, mSouth, danceGrid, danceInner, djBooth, djGlow, barCounter, mirageSign);
  scene.add(mirage);
  streaming.register({
    object: mirage,
    x: 66,
    y: mBaseY + 10,
    z: -132,
    radius: 26,
    kind: 'building',
  });

  // 8d. WALK-IN INTERIOR: Palms Diner (Palm Suburbs, x=-152, z=-32, wide open facing south +Z)
  const diner = new THREE.Group();
  const dBaseY = Math.max(1.2, groundHeightAt(-152, -32));
  diner.position.set(-152, dBaseY, -32);
  const dinerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(19, 0.25, 14),
    new THREE.MeshStandardMaterial({ map: textures.dinerTile, roughness: 0.36 }),
  );
  dinerFloor.position.y = 0.12;
  const dinerBack = new THREE.Mesh(new THREE.BoxGeometry(19, 5.2, 1.2), stuccoMat);
  dinerBack.position.set(0, 2.6, -6.5);
  const dinerRoof = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 15.2), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 }));
  dinerRoof.position.y = 5.6;
  const dinerStripe = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.65, 15.4), new THREE.MeshBasicMaterial({ color: '#22c55e' }));
  dinerStripe.position.y = 6.2;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.15, 1.3), marbleMat);
  counter.position.set(-1.5, 0.8, -3.2);
  diner.add(dinerFloor, dinerBack, dinerRoof, dinerStripe, counter);
  // Classic red vinyl diner booths
  const boothMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.52 });
  [-5.8, -1.8, 2.2, 6.2].forEach((bx) => {
    const booth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 1.8), boothMat);
    booth.position.set(bx, 0.58, 2.2);
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 1.0), marbleMat);
    tbl.position.set(bx, 0.62, 0.2);
    diner.add(booth, tbl);
  });
  scene.add(diner);
  streaming.register({
    object: diner,
    x: -152,
    y: dBaseY + 3.5,
    z: -32,
    radius: 18,
    kind: 'building',
  });

  // 9. Gas Station Canopy & Harbor Cranes & Shipping Containers
  const gasCanopy = new THREE.Group();
  gasCanopy.position.set(-158, 1.2, 74);
  const cTop = new THREE.Mesh(
    new THREE.BoxGeometry(16, 1.0, 10),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35, metalness: 0.25 }),
  );
  cTop.position.y = 5.4;
  cTop.castShadow = true;
  [-5.5, 5.5].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.4, 8), steelMat);
    col.position.set(px, 2.7, 0);
    gasCanopy.add(col);
  });
  gasCanopy.add(cTop);
  scene.add(gasCanopy);
  streaming.register({ object: gasCanopy, x: -158, y: 4, z: 74, radius: 12, kind: 'prop' });

  // Port Shipping Containers (shared single source of truth with STATIC_COLLIDERS!)
  const containerColors = ['#c2410c', '#0369a1', '#15803d', '#b45309', '#475569'];
  const cGeo = new THREE.BoxGeometry(3.2, 3.0, 8.5);
  SHIPPING_CONTAINERS.forEach((sc) => {
    const cont = new THREE.Mesh(
      cGeo,
      new THREE.MeshStandardMaterial({ color: containerColors[sc.colorIdx], roughness: 0.65, metalness: 0.32 }),
    );
    cont.position.set(sc.x, 2.7, sc.z);
    cont.castShadow = true;
    scene.add(cont);
    streaming.register({ object: cont, x: sc.x, y: 2.7, z: sc.z, radius: 6, kind: 'prop' });
  });

  // Harbor Pier & Marina Boat Dock
  const woodMat = new THREE.MeshStandardMaterial({ color: '#785a3a', roughness: 0.9 });
  const dock = new THREE.Mesh(new THREE.BoxGeometry(44, 0.7, 10), woodMat);
  dock.position.set(224, 0.95, 76);
  dock.receiveShadow = true;
  scene.add(dock);
  const portPier = new THREE.Mesh(new THREE.BoxGeometry(12, 0.8, 36), woodMat);
  portPier.position.set(28, 1.0, 266);
  scene.add(portPier);

  // 10. Marina Island Lighthouse with Rotating Beacon
  const lh = new THREE.Group();
  lh.position.set(395, groundHeightAt(395, 115), 115);
  const lhShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 4.2, 26, 12),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }),
  );
  lhShaft.position.y = 13;
  lhShaft.castShadow = true;
  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 3.3, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 }),
  );
  lhStripe.position.y = 14;
  const lhCap = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 3.6, 12),
    new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 }),
  );
  lhCap.position.y = 29;
  const lighthouseBeam = new THREE.Group();
  lighthouseBeam.position.y = 26.2;
  const beamGeo = new THREE.ConeGeometry(6, 56, 12, 1, true);
  beamGeo.rotateZ(-Math.PI / 2);
  beamGeo.translate(28, 0, 0);
  const beamMesh = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  );
  lighthouseBeam.add(beamMesh);
  lh.add(lhShaft, lhStripe, lhCap, lighthouseBeam);
  scene.add(lh);

  // 11. Instanced Palm Trees, Pine Forest & Cypress Bayou Trees (Zero draw call bloat!)
  const palmPositions: [number, number, number][] = [];
  // Beach promenade & Sunset Deco palms
  for (let z = -220; z <= 210; z += 22) {
    palmPositions.push([110, groundHeightAt(110, z), z]);
    if (z % 44 === 0) palmPositions.push([128, groundHeightAt(128, z), z + 10]);
  }
  // Marina Island palms
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 46 + (i % 3) * 14;
    const px = 355 + Math.cos(a) * r;
    const pz = 5 + Math.sin(a) * r * 1.25;
    const py = groundHeightAt(px, pz);
    if (py > 0.6) palmPositions.push([px, py, pz]);
  }
  // Palm Key South island palms
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = 38 + (i % 4) * 16;
    const px = 395 + Math.cos(a) * r;
    const pz = 275 + Math.sin(a) * r;
    const py = groundHeightAt(px, pz);
    if (py > 0.6) palmPositions.push([px, py, pz]);
  }
  // Casa Solis Estate driveway & backyard palms
  [
    [HOUSE_POS.x + 26, HOUSE_POS.z - 18],
    [HOUSE_POS.x + 26, HOUSE_POS.z + 18],
    [HOUSE_POS.x + 8, HOUSE_POS.z - 20],
    [HOUSE_POS.x + 8, HOUSE_POS.z + 20],
    [HOUSE_POS.x - 16, HOUSE_POS.z - 16],
    [HOUSE_POS.x - 16, HOUSE_POS.z + 16],
  ].forEach(([px, pz]) => {
    palmPositions.push([px, groundHeightAt(px, pz), pz]);
  });
  // Downtown boulevard palms
  for (let z = -160; z <= 360; z += 36) {
    palmPositions.push([51, groundHeightAt(51, z), z]);
    palmPositions.push([-28, groundHeightAt(-28, z), z]);
  }

  const palmTrunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 9.2, 6);
  palmTrunkGeo.translate(0, 4.6, 0);
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#7c5c43', roughness: 0.92 });
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmPositions.length);
  const palmFrondGeo = new THREE.ConeGeometry(3.3, 1.5, 6);
  palmFrondGeo.translate(0, 9.1, 0);
  const palmFrondMat = new THREE.MeshStandardMaterial({ color: '#2f6f3e', roughness: 0.78 });
  const palmFronds = new THREE.InstancedMesh(palmFrondGeo, palmFrondMat, palmPositions.length);

  const dummy = new THREE.Object3D();
  palmPositions.forEach(([px, py, pz], i) => {
    const s = 0.85 + ((i * 37) % 10) * 0.032;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0.05 * Math.sin(i), i * 1.1, 0.04 * Math.cos(i));
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(i, dummy.matrix);
    palmFronds.setMatrixAt(i, dummy.matrix);
  });
  palmTrunks.computeBoundingSphere();
  palmFronds.computeBoundingSphere();
  scene.add(palmTrunks, palmFronds);

  // Pine Forest (north-west hills) & Cypress Trees (bayou)
  const forestCoords: [number, number, number, boolean][] = [];
  for (let i = 0; i < 65; i++) {
    const x = -185 - ((i * 73) % 235);
    const z = -215 - ((i * 97) % 185);
    const y = groundHeightAt(x, z);
    if (y > 0.6) forestCoords.push([x, y, z, false]);
  }
  for (let i = 0; i < 42; i++) {
    const x = -175 - ((i * 61) % 210);
    const z = 165 + ((i * 83) % 130);
    const y = groundHeightAt(x, z);
    forestCoords.push([x, Math.max(-0.2, y), z, true]);
  }
  const fTrunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 6.2, 6);
  fTrunkGeo.translate(0, 3.1, 0);
  const fCrownGeo = new THREE.ConeGeometry(3.6, 10.5, 6);
  fCrownGeo.translate(0, 8.2, 0);
  const fTrunks = new THREE.InstancedMesh(fTrunkGeo, palmTrunkMat, forestCoords.length);
  const fCrowns = new THREE.InstancedMesh(
    fCrownGeo,
    new THREE.MeshStandardMaterial({ color: '#2b4d2a', roughness: 0.88 }),
    forestCoords.length,
  );
  forestCoords.forEach(([fx, fy, fz, isCypress], i) => {
    const sc = 0.82 + ((i * 29) % 10) * 0.045;
    dummy.position.set(fx, fy, fz);
    dummy.rotation.set(0, i * 0.8, 0);
    dummy.scale.set(sc, isCypress ? sc * 1.2 : sc, sc);
    dummy.updateMatrix();
    fTrunks.setMatrixAt(i, dummy.matrix);
    fCrowns.setMatrixAt(i, dummy.matrix);
  });
  fTrunks.computeBoundingSphere();
  fCrowns.computeBoundingSphere();
  scene.add(fTrunks, fCrowns);

  // 12. Instanced Streetlights along main avenues (glow automatically at night!)
  const lampCoords: [number, number][] = [];
  for (let z = -180; z <= 120; z += 40) {
    lampCoords.push([101, z]);
    lampCoords.push([49, z]);
    lampCoords.push([-31, z]);
  }
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.2, 6);
  poleGeo.translate(0, 3.6, 0);
  const poles = new THREE.InstancedMesh(poleGeo, steelMat, lampCoords.length);
  const bulbGeo = new THREE.BoxGeometry(1.1, 0.22, 0.5);
  bulbGeo.translate(0, 7.3, 0);
  const streetBulbMat = new THREE.MeshBasicMaterial({ color: '#ffe5a3' });
  const bulbs = new THREE.InstancedMesh(bulbGeo, streetBulbMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 1.25, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    bulbs.setMatrixAt(i, dummy.matrix);
  });
  poles.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  scene.add(poles, bulbs);

  // 13. Beach Umbrellas along Bayfront Beach
  const umbColors = ['#f97316', '#06b6d4', '#f43f5e', '#eab308'];
  for (let i = 0; i < 14; i++) {
    const ux = 132 + (i % 2) * 8;
    const uz = -170 + i * 24;
    const uy = groundHeightAt(ux, uz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), steelMat);
    pole.position.set(ux, uy + 1.2, uz);
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.7 }),
    );
    top.position.set(ux, uy + 2.45, uz);
    scene.add(pole, top);
  }

  // 14. Live Cycling Traffic Lights
  const trafficLights: TrafficLightNode[] = TRAFFIC_LIGHT_POSITIONS.map(([tx, tz]) => {
    const g = new THREE.Group();
    g.position.set(tx + 8.5, 1.25, tz + 8.5);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5.4, 6), steelMat);
    post.position.y = 2.7;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.18, 0.18), steelMat);
    arm.position.set(-2.2, 5.1, 0);
    const nsRed = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const nsGreen = new THREE.MeshBasicMaterial({ color: '#14532d' });
    const ewRed = new THREE.MeshBasicMaterial({ color: '#450a0a' });
    const ewGreen = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    const m1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), nsRed);
    m1.position.set(-2.6, 5.3, 0);
    const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), nsGreen);
    m2.position.set(-2.6, 4.85, 0);
    const m3 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), ewRed);
    m3.position.set(-3.4, 5.3, 0);
    const m4 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), ewGreen);
    m4.position.set(-3.4, 4.85, 0);
    g.add(post, arm, m1, m2, m3, m4);
    scene.add(g);
    return { x: tx, z: tz, nsRed, nsGreen, ewRed, ewGreen };
  });

  // 15. Interactive Zone Glowing Rings (Garages, Shops, Docks, Helipads)
  const zoneRings: THREE.Mesh[] = [];
  INTERACTIVE_ZONES.forEach((zone) => {
    const ringGeo = new THREE.RingGeometry(zone.radius * 0.42, zone.radius * 0.56, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: zone.color,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    const zy = Math.max(WATER_Y + 0.12, groundHeightAt(zone.x, zone.z) + 0.18);
    ring.position.set(zone.x, zy, zone.z);
    scene.add(ring);
    zoneRings.push(ring);
  });

  // 16. Mission Beacon Pillar
  const missionMarker = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.2, 48, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = 24;
  const mRing = new THREE.Mesh(
    new THREE.RingGeometry(3.5, 4.8, 28),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  mRing.rotation.x = -Math.PI / 2;
  mRing.position.y = 0.25;
  missionMarker.add(beam, mRing);
  missionMarker.visible = false;
  scene.add(missionMarker);

  // 17. Wildlife (Seagulls over coast, Alligators in Bayou, Deer in Pine Forest)
  const wildlife: WildlifeActor[] = [];
  for (let i = 0; i < 8; i++) {
    const gull = buildSeagull();
    const ox = i < 5 ? 160 + (i % 3) * 35 : 340;
    const oz = -140 + i * 38;
    scene.add(gull);
    wildlife.push({ kind: 'seagull', mesh: gull, originX: ox, originZ: oz, radius: 22 + (i % 3) * 8, speed: 0.45 + (i % 3) * 0.12, phase: i * 1.3 });
  }
  for (let i = 0; i < 4; i++) {
    const gator = buildAlligator();
    scene.add(gator);
    wildlife.push({ kind: 'gator', mesh: gator, originX: -260 - i * 24, originZ: 220 + (i % 2) * 36, radius: 12, speed: 0.18, phase: i * 1.7 });
  }
  for (let i = 0; i < 4; i++) {
    const deer = buildDeer();
    scene.add(deer);
    wildlife.push({ kind: 'deer', mesh: deer, originX: -260 - i * 28, originZ: -280 - (i % 2) * 40, radius: 14, speed: 0.22, phase: i * 2.1 });
  }

  // 18. Fluffy High Coastal Clouds
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.98, metalness: 0 });
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const cx = (i % 4) * 260 - 390;
    const cz = Math.floor(i / 4) * 260 - 390;
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(18 + j * 5, 8, 6), cloudMat);
      puff.scale.set(1.8, 0.45, 1.2);
      puff.position.set((j - 1) * 20, (j % 2) * 4, (j - 1) * 6);
      cg.add(puff);
    }
    cg.position.set(cx, 165 + (i % 3) * 18, cz);
    clouds.add(cg);
  }
  scene.add(clouds);

  // 19. Pooled Rain Particles (moved relative to player camera)
  const rainCount = 900;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 90;
    rainPositions[i * 3 + 1] = Math.random() * 48;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: '#cbd5e1',
    size: 0.6,
    map: textures.rainDrop,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  rainPoints.frustumCulled = false;
  scene.add(rainPoints);

  const bobbingProps: { mesh: THREE.Object3D; baseY: number; phase: number; x: number; z: number }[] = [];
  const swayFoliage: { mesh: THREE.Object3D; baseRotZ: number; baseRotX: number; phase: number }[] = [];

  // Hydrate ALL bundled CC0 .glb models asynchronously (zero external URLs, 100% offline!)
  void (async () => {
    const [
      skyA, skyB, skyC, skyD, skyE, shopA, shopB, awning,
      houseA, houseB, houseD, houseF, houseK, planter,
      whA, whB, indTank, chimney,
      lampCurved, lampDouble, barrier, signHwy,
      sail, palmT, palmB, pine, oak, bush, rock,
      sofa, lounger, bed, fridge, stove, cabinet, tableCoffee, tv, toilet, tub, plant, chair, tableDining, lampFloor,
    ] = await Promise.all([
      loadPackagedModel('skyscraperA'),
      loadPackagedModel('skyscraperB'),
      loadPackagedModel('skyscraperC'),
      loadPackagedModel('skyscraperD'),
      loadPackagedModel('skyscraperE'),
      loadPackagedModel('shopA'),
      loadPackagedModel('shopB'),
      loadPackagedModel('awning'),
      loadPackagedModel('houseA'),
      loadPackagedModel('houseB'),
      loadPackagedModel('houseD'),
      loadPackagedModel('houseF'),
      loadPackagedModel('houseK'),
      loadPackagedModel('planter'),
      loadPackagedModel('warehouseA'),
      loadPackagedModel('warehouseB'),
      loadPackagedModel('industrialTank'),
      loadPackagedModel('chimney'),
      loadPackagedModel('lampCurved'),
      loadPackagedModel('lampDouble'),
      loadPackagedModel('barrier'),
      loadPackagedModel('signHighway'),
      loadPackagedModel('sailboat'),
      loadPackagedModel('palmTall'),
      loadPackagedModel('palmBend'),
      loadPackagedModel('pineTree'),
      loadPackagedModel('treeOak'),
      loadPackagedModel('bushLarge'),
      loadPackagedModel('rockLarge'),
      loadPackagedModel('sofaCorner'),
      loadPackagedModel('poolLounger'),
      loadPackagedModel('bedDouble'),
      loadPackagedModel('kitchenFridge'),
      loadPackagedModel('kitchenStove'),
      loadPackagedModel('kitchenCabinet'),
      loadPackagedModel('tableCoffee'),
      loadPackagedModel('tvModern'),
      loadPackagedModel('toilet'),
      loadPackagedModel('bathtub'),
      loadPackagedModel('pottedPlant'),
      loadPackagedModel('chairModern'),
      loadPackagedModel('tableDining'),
      loadPackagedModel('lampFloor'),
    ]);

    const modelMap = {
      skyscraperA: skyA,
      skyscraperB: skyB,
      skyscraperC: skyC,
      skyscraperD: skyD,
      skyscraperE: skyE,
      shopA,
      shopB,
      houseA,
      houseB,
      houseD,
      houseF,
      houseK,
      warehouseA: whA,
      warehouseB: whB,
      industrialTank: indTank,
    };

    // Real GLB Downtown Skyscrapers (exact match to STATIC_COLLIDERS!)
    for (const s of GLB_TOWER_SPOTS) {
      const entry = modelMap[s.model];
      if (!entry) continue;
      const mesh = clonePackagedModel(entry);
      normalizeToHeight(mesh, s.h);
      upgradePropMaterials(mesh, { roughness: 0.24, metalness: 0.58, envMapIntensity: 1.55 });
      const ty = Math.max(1.2, groundHeightAt(s.x, s.z));
      mesh.position.set(s.x, ty, s.z);
      mesh.rotation.y = s.yaw;
      scene.add(mesh);
      streaming.register({ object: mesh, x: s.x, y: ty + s.h * 0.5, z: s.z, radius: s.h * 0.62, kind: 'building' });
      streaming.addOccluder({ minX: s.x - s.halfW, maxX: s.x + s.halfW, minZ: s.z - s.halfD, maxZ: s.z + s.halfD, height: s.h });
    }

    // Real GLB Commercial Shops & Strip Stores
    for (const s of GLB_SHOP_SPOTS) {
      const entry = modelMap[s.model];
      if (!entry) continue;
      const mesh = clonePackagedModel(entry);
      normalizeToHeight(mesh, s.h);
      upgradePropMaterials(mesh, { roughness: 0.52, metalness: 0.16, envMapIntensity: 1.3 });
      const ty = Math.max(1.2, groundHeightAt(s.x, s.z));
      mesh.position.set(s.x, ty, s.z);
      mesh.rotation.y = s.yaw;
      scene.add(mesh);
      streaming.register({ object: mesh, x: s.x, y: ty + s.h * 0.5, z: s.z, radius: 16, kind: 'building' });
    }

    // Real GLB Suburban Villas in Palm Suburbs & Casa Solis Estates
    for (const s of GLB_VILLA_SPOTS) {
      const entry = modelMap[s.model];
      if (!entry) continue;
      const villa = clonePackagedModel(entry);
      normalizeToHeight(villa, s.h);
      upgradePropMaterials(villa, { roughness: 0.68, metalness: 0.06, envMapIntensity: 1.2 });
      const vy = Math.max(1.2, groundHeightAt(s.x, s.z));
      villa.position.set(s.x, vy, s.z);
      villa.rotation.y = s.yaw;
      scene.add(villa);
      streaming.register({ object: villa, x: s.x, y: vy + s.h * 0.5, z: s.z, radius: 15, kind: 'building' });
    }

    // Real GLB Industrial Warehouses & Tanks at Harbor Port & South Docks
    for (const s of GLB_INDUSTRIAL_SPOTS) {
      const entry = modelMap[s.model];
      if (!entry) continue;
      const mesh = clonePackagedModel(entry);
      normalizeToHeight(mesh, s.h);
      upgradePropMaterials(mesh, { roughness: 0.58, metalness: 0.36, envMapIntensity: 1.25 });
      const ty = Math.max(1.2, groundHeightAt(s.x, s.z));
      mesh.position.set(s.x, ty, s.z);
      mesh.rotation.y = s.yaw;
      scene.add(mesh);
      streaming.register({ object: mesh, x: s.x, y: ty + s.h * 0.5, z: s.z, radius: 18, kind: 'building' });
    }
    if (chimney) {
      [[-70, 290], [18, 355]].forEach(([cx, cz]) => {
        const cm = clonePackagedModel(chimney);
        normalizeToHeight(cm, 22);
        upgradePropMaterials(cm, { roughness: 0.65, metalness: 0.32 });
        cm.position.set(cx, 1.2, cz);
        scene.add(cm);
        streaming.register({ object: cm, x: cx, y: 12, z: cz, radius: 16, kind: 'prop' });
      });
    }

    // Street Props: Highway signs, curved lamps, awnings, construction barriers, planters
    if (signHwy) {
      [[102, 20, Math.PI / 2], [-30, 120, 0], [312, 20, Math.PI / 2]].forEach(([sx, sz, yaw]) => {
        const sm = clonePackagedModel(signHwy);
        normalizeToHeight(sm, 7.6);
        upgradePropMaterials(sm, { roughness: 0.45, metalness: 0.45 });
        sm.position.set(sx, 1.25, sz);
        sm.rotation.y = yaw;
        scene.add(sm);
        streaming.register({ object: sm, x: sx, y: 5, z: sz, radius: 12, kind: 'prop' });
      });
    }
    if (lampCurved && lampDouble) {
      for (let z = -140; z <= 100; z += 60) {
        const lm = clonePackagedModel(z % 120 === 0 ? lampDouble : lampCurved);
        normalizeToHeight(lm, 8.2);
        upgradePropMaterials(lm, { roughness: 0.38, metalness: 0.62 });
        lm.position.set(84, 1.25, z);
        lm.rotation.y = -Math.PI / 2;
        scene.add(lm);
        streaming.register({ object: lm, x: 84, y: 5, z, radius: 10, kind: 'prop' });
      }
    }
    if (barrier) {
      [[56, 212], [62, 212], [-128, -252], [-122, -252]].forEach(([bx, bz]) => {
        const bm = clonePackagedModel(barrier);
        normalizeToHeight(bm, 1.2);
        upgradePropMaterials(bm, { roughness: 0.72, metalness: 0.1 });
        bm.position.set(bx, 1.25, bz);
        scene.add(bm);
        streaming.register({ object: bm, x: bx, y: 1.8, z: bz, radius: 5, kind: 'prop' });
      });
    }
    if (awning) {
      [[75, -36, Math.PI / 2], [75, 70, Math.PI / 2]].forEach(([ax, az, yaw]) => {
        const am = clonePackagedModel(awning);
        normalizeToHeight(am, 3.6);
        upgradePropMaterials(am, { roughness: 0.55, metalness: 0.1 });
        am.position.set(ax, 1.25, az);
        am.rotation.y = yaw;
        scene.add(am);
        streaming.register({ object: am, x: ax, y: 3, z: az, radius: 8, kind: 'prop' });
      });
    }

    // Real GLB Sailboats moored in Solis Bay & Marina Island Harbor (synced to waveHeightAt!)
    const sailSpots: [number, number, number][] = [
      [198, -32, 0.3],
      [226, -78, 1.8],
      [268, 128, -0.5],
      [485, 88, 2.1],
      [255, 222, 0.8],
      [182, 152, -1.2],
    ];
    if (sail) {
      sailSpots.forEach(([sx, sz, yaw], i) => {
        const boat = clonePackagedModel(sail);
        normalizeToHeight(boat, 9.5);
        upgradePropMaterials(boat, { roughness: 0.42, metalness: 0.12 });
        const by = WATER_Y - 0.15;
        boat.position.set(sx, by, sz);
        boat.rotation.y = yaw;
        scene.add(boat);
        bobbingProps.push({ mesh: boat, baseY: by, phase: i * 1.4, x: sx, z: sz });
        streaming.register({ object: boat, x: sx, y: by + 4, z: sz, radius: 12, kind: 'prop' });
      });
    }

    // Helper to place interior GLB furniture cleanly grounded on floor
    const placeFurn = (
      entry: Awaited<ReturnType<typeof loadPackagedModel>>,
      x: number,
      floorY: number,
      z: number,
      h: number,
      yaw = 0,
      rough = 0.72,
    ) => {
      if (!entry) return;
      const m = clonePackagedModel(entry);
      normalizeToHeight(m, h);
      upgradePropMaterials(m, { roughness: rough, metalness: 0.08 });
      m.position.set(x, floorY, z);
      m.rotation.y = yaw;
      scene.add(m);
      streaming.register({ object: m, x, y: floorY + h * 0.5, z, radius: 6, kind: 'interior', alwaysVisible: true });
    };

    // Lucas's Home (Casa Solis) full CC0 furniture (Living, Kitchen, Bedroom, Bathroom, Patio)
    const lfY = casaBaseY + 0.32;
    placeFurn(sofa, HOUSE_POS.x + 2.2, casaBaseY + 0.28, HOUSE_POS.z + 2.2, 1.15, Math.PI / 2, 0.82);
    placeFurn(tableCoffee, HOUSE_POS.x - 9.2, lfY, HOUSE_POS.z - 0.2, 0.55, 0, 0.3);
    placeFurn(tv, HOUSE_POS.x - 13.6, lfY + 0.6, HOUSE_POS.z - 0.2, 1.55, Math.PI / 2, 0.22);
    placeFurn(bed, HOUSE_POS.x - 11.4, lfY, HOUSE_POS.z - 8.4, 0.98, 0, 0.85);
    placeFurn(fridge, HOUSE_POS.x - 13.6, lfY, HOUSE_POS.z + 8.6, 2.25, Math.PI / 2, 0.25);
    placeFurn(stove, HOUSE_POS.x - 13.6, lfY, HOUSE_POS.z + 6.4, 1.12, Math.PI / 2, 0.35);
    placeFurn(cabinet, HOUSE_POS.x - 13.6, lfY, HOUSE_POS.z + 4.4, 1.05, Math.PI / 2, 0.62);
    placeFurn(toilet, HOUSE_POS.x - 6.2, lfY, HOUSE_POS.z - 9.4, 0.92, 0, 0.22);
    placeFurn(tub, HOUSE_POS.x - 3.6, lfY, HOUSE_POS.z - 9.0, 0.82, Math.PI / 2, 0.2);
    placeFurn(tableDining, HOUSE_POS.x - 4.2, lfY, HOUSE_POS.z + 3.2, 0.92, 0, 0.58);
    placeFurn(chair, HOUSE_POS.x - 5.4, lfY, HOUSE_POS.z + 3.2, 0.98, Math.PI / 2, 0.78);
    placeFurn(chair, HOUSE_POS.x - 3.0, lfY, HOUSE_POS.z + 3.2, 0.98, -Math.PI / 2, 0.78);
    placeFurn(plant, HOUSE_POS.x + 1.8, casaBaseY + 0.28, HOUSE_POS.z - 8.8, 1.65, 0, 0.75);
    placeFurn(lampFloor, HOUSE_POS.x - 12.6, lfY, HOUSE_POS.z - 3.4, 2.0, 0, 0.45);
    if (lounger) {
      for (let i = 0; i < 3; i++) {
        const lx = HOUSE_POS.x + 16.5;
        const lz = HOUSE_POS.z - 6.5 + i * 3.4;
        placeFurn(lounger, lx, casaBaseY + 0.28, lz, 0.92, -Math.PI / 2, 0.65);
      }
    }
    if (planter) {
      placeFurn(planter, HOUSE_POS.x + 5.8, casaBaseY + 0.28, HOUSE_POS.z - 10.6, 1.2, 0, 0.82);
      placeFurn(planter, HOUSE_POS.x + 5.8, casaBaseY + 0.28, HOUSE_POS.z + 10.6, 1.2, 0, 0.82);
    }

    // Maya's Home (Marina Villa) full CC0 furniture (distinct layout & palette!)
    const mfY = mayaBaseY + 0.34;
    placeFurn(sofa, MAYA_HOME_POS.x - 1.8, mfY, MAYA_HOME_POS.z - 1.2, 1.12, -Math.PI / 2, 0.8);
    placeFurn(tableCoffee, MAYA_HOME_POS.x - 4.2, mfY, MAYA_HOME_POS.z - 1.2, 0.56, 0, 0.28);
    placeFurn(tv, MAYA_HOME_POS.x + 1.2, mfY + 0.35, MAYA_HOME_POS.z - 1.2, 1.6, -Math.PI / 2, 0.22);
    placeFurn(bed, MAYA_HOME_POS.x + 8.6, mfY, MAYA_HOME_POS.z - 7.8, 1.0, Math.PI, 0.84);
    placeFurn(toilet, MAYA_HOME_POS.x + 1.2, mfY, MAYA_HOME_POS.z - 9.2, 0.92, 0, 0.22);
    placeFurn(tub, MAYA_HOME_POS.x - 1.4, mfY, MAYA_HOME_POS.z - 8.8, 0.82, 0, 0.2);
    placeFurn(fridge, MAYA_HOME_POS.x + 11.4, mfY, MAYA_HOME_POS.z + 8.2, 2.25, -Math.PI / 2, 0.25);
    placeFurn(stove, MAYA_HOME_POS.x + 11.4, mfY, MAYA_HOME_POS.z + 5.8, 1.12, -Math.PI / 2, 0.35);
    placeFurn(cabinet, MAYA_HOME_POS.x + 11.4, mfY, MAYA_HOME_POS.z + 3.4, 1.05, -Math.PI / 2, 0.62);
    placeFurn(tableDining, MAYA_HOME_POS.x + 2.8, mfY, MAYA_HOME_POS.z + 5.4, 0.92, 0, 0.56);
    placeFurn(chair, MAYA_HOME_POS.x + 1.6, mfY, MAYA_HOME_POS.z + 5.4, 0.98, Math.PI / 2, 0.78);
    placeFurn(chair, MAYA_HOME_POS.x + 4.0, mfY, MAYA_HOME_POS.z + 5.4, 0.98, -Math.PI / 2, 0.78);
    placeFurn(plant, MAYA_HOME_POS.x - 8.6, mfY, MAYA_HOME_POS.z - 8.6, 1.75, 0, 0.75);
    placeFurn(lampFloor, MAYA_HOME_POS.x + 10.6, mfY, MAYA_HOME_POS.z - 2.6, 2.0, 0, 0.45);
    placeFurn(lounger, MAYA_HOME_POS.x - 18.8, mayaBaseY + 0.28, MAYA_HOME_POS.z + 10.0, 0.92, Math.PI / 2, 0.65);
    placeFurn(lounger, MAYA_HOME_POS.x - 18.8, mayaBaseY + 0.28, MAYA_HOME_POS.z + 13.4, 0.92, Math.PI / 2, 0.65);
    if (planter) {
      placeFurn(planter, MAYA_HOME_POS.x - 10.8, mayaBaseY + 0.28, MAYA_HOME_POS.z - 10.6, 1.25, 0, 0.8);
      placeFurn(planter, MAYA_HOME_POS.x - 10.8, mayaBaseY + 0.28, MAYA_HOME_POS.z + 10.6, 1.25, 0, 0.8);
    }

    // Real GLB Detailed Palm Trees (with subtle wind sway!)
    const heroPalms: [number, number, number][] = [
      [HOUSE_POS.x + 24, HOUSE_POS.z - 12, 11.5],
      [HOUSE_POS.x + 24, HOUSE_POS.z + 12, 10.8],
      [MAYA_HOME_POS.x - 16, MAYA_HOME_POS.z - 12, 11.8],
      [MAYA_HOME_POS.x - 16, MAYA_HOME_POS.z + 18, 10.6],
      [118, -18, 12.2],
      [118, -56, 11.6],
      [118, 52, 12.0],
      [118, 110, 11.2],
      [330, 8, 11.4],
      [375, -18, 12.4],
      [378, 255, 12.0],
      [410, 292, 11.8],
    ];
    heroPalms.forEach(([px, pz, ph], i) => {
      const entry = i % 2 === 0 ? palmT : palmB;
      if (!entry) return;
      const pMesh = clonePackagedModel(entry);
      normalizeToHeight(pMesh, ph);
      upgradePropMaterials(pMesh, { roughness: 0.78, metalness: 0.02 });
      const py = groundHeightAt(px, pz);
      pMesh.position.set(px, py, pz);
      pMesh.rotation.y = i * 1.3;
      scene.add(pMesh);
      swayFoliage.push({ mesh: pMesh, baseRotZ: 0, baseRotX: 0, phase: i * 0.9 });
      streaming.register({ object: pMesh, x: px, y: py + ph * 0.5, z: pz, radius: 9, kind: 'foliage' });
    });

    // Real GLB Oaks & Bushes along Suburbs & Estates (with gentle wind sway!)
    if (oak) {
      [[-228, -95], [-232, 32], [-285, -145], [-290, 42], [-178, 45]].forEach(([ox, oz], i) => {
        const om = clonePackagedModel(oak);
        normalizeToHeight(om, 9.8 + (i % 3) * 1.4);
        upgradePropMaterials(om, { roughness: 0.84, metalness: 0.02 });
        const oy = groundHeightAt(ox, oz);
        om.position.set(ox, oy, oz);
        om.rotation.y = i * 1.1;
        scene.add(om);
        swayFoliage.push({ mesh: om, baseRotZ: 0, baseRotX: 0, phase: i * 1.7 + 0.5 });
        streaming.register({ object: om, x: ox, y: oy + 5, z: oz, radius: 10, kind: 'foliage' });
      });
    }
    if (bush) {
      [
        [HOUSE_POS.x + 12, HOUSE_POS.z - 18], [HOUSE_POS.x + 12, HOUSE_POS.z + 18],
        [MAYA_HOME_POS.x - 20, MAYA_HOME_POS.z - 8], [MAYA_HOME_POS.x - 20, MAYA_HOME_POS.z + 2],
        [106, -42], [106, 4], [106, 56], [-145, -18],
      ].forEach(([bx, bz], i) => {
        const bm = clonePackagedModel(bush);
        normalizeToHeight(bm, 1.85);
        upgradePropMaterials(bm, { roughness: 0.88, metalness: 0.02 });
        bm.position.set(bx, groundHeightAt(bx, bz), bz);
        bm.rotation.y = i * 1.4;
        scene.add(bm);
        swayFoliage.push({ mesh: bm, baseRotZ: 0, baseRotX: 0, phase: i * 0.7 });
        streaming.register({ object: bm, x: bx, y: 2.0, z: bz, radius: 5, kind: 'foliage' });
      });
    }

    // Real GLB Pines at Canyon Bluffs / Pine Ridge & Coastal Rocks along shoreline
    if (pine) {
      for (let i = 0; i < 18; i++) {
        const px = -230 - (i % 6) * 28;
        const pz = -265 - Math.floor(i / 6) * 30;
        const pMesh = clonePackagedModel(pine);
        const ph = 11.5 + (i % 4) * 2.2;
        normalizeToHeight(pMesh, ph);
        upgradePropMaterials(pMesh, { roughness: 0.85, metalness: 0.02 });
        const py = groundHeightAt(px, pz);
        pMesh.position.set(px, py, pz);
        pMesh.rotation.y = i * 0.9;
        scene.add(pMesh);
        swayFoliage.push({ mesh: pMesh, baseRotZ: 0, baseRotX: 0, phase: i * 0.55 });
        streaming.register({ object: pMesh, x: px, y: py + ph * 0.5, z: pz, radius: 9, kind: 'foliage' });
      }
    }
    if (rock) {
      const rockSpots: [number, number, number][] = [
        [152, -165, 3.8],
        [156, -42, 3.2],
        [158, 92, 4.1],
        [285, -72, 4.5],
        [432, 45, 5.0],
        [-385, -245, 6.2],
        [-425, -310, 7.0],
        [330, 320, 4.2],
      ];
      rockSpots.forEach(([rx, rz, rh], i) => {
        const rMesh = clonePackagedModel(rock);
        normalizeToHeight(rMesh, rh);
        upgradePropMaterials(rMesh, { roughness: 0.92, metalness: 0.04 });
        const ry = Math.max(-0.5, groundHeightAt(rx, rz));
        rMesh.position.set(rx, ry, rz);
        rMesh.rotation.y = i * 1.7;
        scene.add(rMesh);
        streaming.register({ object: rMesh, x: rx, y: ry + rh * 0.5, z: rz, radius: 6, kind: 'prop' });
      });
    }
  })();

  return {
    skyMat,
    oceanMesh,
    oceanMat,
    oceanUniforms,
    streaming,
    streetBulbMat,
    skyscraperMat,
    roadMaterials,
    lighthouseBeam,
    trafficLights,
    wildlife,
    missionMarker,
    zoneRings,
    rainPoints,
    rainPositions,
    sunLight,
    hemiLight,
    rimLight,
    clouds,
    bobbingProps,
    swayFoliage,
  };
}
