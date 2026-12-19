import * as THREE from 'three';
import {
  BRIDGE_HALF_WIDTH,
  BRIDGE_X_END,
  BRIDGE_X_START,
  BRIDGE_Z,
  bridgeDeckHeightAt,
  BUILDINGS,
  groundHeightAt,
  HOUSE_POS,
  INTERACTIVE_ZONES,
  ROAD_SEGMENTS,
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
  oceanMat: THREE.MeshPhysicalMaterial;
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
  bobbingProps: { mesh: THREE.Object3D; baseY: number; phase: number }[];
}

export function buildCoastalWorld(
  scene: THREE.Scene,
  textures: TextureBundle,
  isSoftwareGl: boolean,
): WorldHandles {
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

  // 4. Vast Horizon Ocean Surface with crisp Fresnel-style reflections
  const oceanGeo = new THREE.PlaneGeometry(3600, 3600, 32, 32);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: '#0b6e8a',
    roughness: 0.11,
    metalness: 0.42,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.38, 0.38),
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
    transparent: true,
    opacity: 0.88,
  });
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
    const baseY = Math.max(1.2, groundHeightAt(b.x, b.z));
    const g = new THREE.Group();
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

      // Crown accent ring + antenna mast
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.74, 1.4, b.d * 0.74),
        new THREE.MeshStandardMaterial({ color: b.accent ?? '#f59e0b', emissive: b.accent ?? '#f59e0b', emissiveIntensity: 0.35, roughness: 0.3 }),
      );
      crown.position.y = b.h + 0.4;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, 16, 6), steelMat);
      mast.position.y = b.h + 8;
      g.add(crown, mast);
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
      g.add(cap, neonFin, awning);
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
      // Pitched terracotta/coastal roof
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
  });

  // 8b. CASA SOLIS — Our Modern Luxury Oceanfront House (Walk-in Patio, Pool, Interior & Weapon Locker!)
  const casa = new THREE.Group();
  casa.position.set(HOUSE_POS.x, Math.max(1.2, groundHeightAt(HOUSE_POS.x, HOUSE_POS.z)), HOUSE_POS.z);

  const stuccoMat = new THREE.MeshStandardMaterial({ color: '#f8f5ef', roughness: 0.62, metalness: 0.04 });
  const cedarMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.72, metalness: 0.05 });
  const marbleMat = new THREE.MeshStandardMaterial({ map: textures.marbleDeck, roughness: 0.28, metalness: 0.08 });
  const casaGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    metalness: 0.25,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.42,
    envMapIntensity: 1.9,
  });
  const warmGlowMat = new THREE.MeshBasicMaterial({ color: '#ffedd5' });
  const poolMat = new THREE.MeshPhysicalMaterial({
    map: textures.poolTile,
    color: '#06b6d4',
    emissive: '#0891b2',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  // Travertine marble estate pad & driveway apron
  const pad = new THREE.Mesh(new THREE.BoxGeometry(52, 0.28, 46), marbleMat);
  pad.position.set(4, 0.14, 0);
  pad.receiveShadow = true;
  casa.add(pad);

  // Main residence ground-floor back volume (warm lit open-plan living room)
  const mainVol = new THREE.Mesh(new THREE.BoxGeometry(14, 4.6, 22), stuccoMat);
  mainVol.position.set(-9, 2.44, 0);
  mainVol.castShadow = true;
  mainVol.receiveShadow = true;
  casa.add(mainVol);

  // Cantilevered upper floor overhanging the walk-in glass patio!
  const upperVol = new THREE.Mesh(new THREE.BoxGeometry(20, 4.2, 24), stuccoMat);
  upperVol.position.set(-5, 6.7, 0);
  upperVol.castShadow = true;
  upperVol.receiveShadow = true;
  casa.add(upperVol);

  // Cedar wood soffit ceiling + warm interior recessed light strips
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(10, 0.22, 22), cedarMat);
  soffit.position.set(0.5, 4.55, 0);
  const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 18), warmGlowMat);
  lightStrip.position.set(0.2, 4.42, 0);
  casa.add(soffit, lightStrip);

  // Modern floor-to-ceiling tinted glass sliding wall facing the pool
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 18), casaGlassMat);
  frontGlass.position.set(-2.0, 2.4, 0);
  const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 18), casaGlassMat);
  upperGlass.position.set(5.05, 6.7, 0);
  casa.add(frontGlass, upperGlass);

  // Upper glass balcony rail
  const balRail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.0, 22), casaGlassMat);
  balRail.position.set(7.2, 5.2, 0);
  const balDeck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 24), marbleMat);
  balDeck.position.set(6.0, 4.6, 0);
  casa.add(balRail, balDeck);

  // Walk-in patio furniture (sectional sofa + coffee table + glowing rug)
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 5.4), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 }));
  sofaBase.position.set(0.8, 0.55, -4.5);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 5.4), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 }));
  sofaBack.position.set(-0.05, 0.9, -4.5);
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 2.8), cedarMat);
  table.position.set(3.2, 0.48, -4.5);
  casa.add(sofaBase, sofaBack, table);

  // Glowing Tactical Weapon Locker Rack (all 7 weapons restocked here!)
  const lockerCab = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 2.5, 3.2),
    new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.72, roughness: 0.3 }),
  );
  lockerCab.position.set(-1.1, 1.5, 6.8);
  const lockerGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 2.0, 2.6),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
  );
  lockerGlow.position.set(-0.45, 1.5, 6.8);
  casa.add(lockerCab, lockerGlow);

  // Turquoise Infinity Swimming Pool + coping edge + sun loungers
  const pool = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.14, 15.5), poolMat);
  pool.position.set(10.5, 0.28, 1.0);
  const poolLip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, 16.6), stuccoMat);
  poolLip.position.set(10.5, 0.2, 1.0);
  casa.add(poolLip, pool);

  // Poolside loungers
  for (let i = 0; i < 3; i++) {
    const chair = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.32, 0.95),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.75 }),
    );
    chair.position.set(10.5, 0.42, -10.0 + i * -2.2);
    casa.add(chair);
  }

  // Casa Solis warm neon accent entrance sign
  const signBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.45, 6.2),
    new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
  );
  signBar.position.set(5.1, 4.75, 0);
  casa.add(signBar);

  // Subtle estate perimeter hedge
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#1f5e3b', roughness: 0.9 });
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(50, 1.4, 1.4), hedgeMat);
  h1.position.set(4, 0.85, -22);
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(50, 1.4, 1.4), hedgeMat);
  h2.position.set(4, 0.85, 22);
  casa.add(h1, h2);

  scene.add(casa);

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

  // Port Shipping Containers
  const containerColors = ['#c2410c', '#0369a1', '#15803d', '#b45309', '#475569'];
  const cGeo = new THREE.BoxGeometry(3.2, 3.0, 8.5);
  for (let i = 0; i < 12; i++) {
    const cx = -90 + (i % 6) * 14;
    const cz = 198 + Math.floor(i / 6) * 11;
    const cont = new THREE.Mesh(
      cGeo,
      new THREE.MeshStandardMaterial({ color: containerColors[i % containerColors.length], roughness: 0.65, metalness: 0.32 }),
    );
    cont.position.set(cx, 2.7, cz);
    cont.castShadow = true;
    scene.add(cont);
  }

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

  const bobbingProps: { mesh: THREE.Object3D; baseY: number; phase: number }[] = [];

  // Hydrate real bundled CC0 .glb models asynchronously (zero external URLs, 100% offline!)
  void (async () => {
    const [skyA, skyC, houseA, houseF, sail, palmT, palmB, pine, rock, sofa, lounger] =
      await Promise.all([
        loadPackagedModel('skyscraperA'),
        loadPackagedModel('skyscraperC'),
        loadPackagedModel('houseA'),
        loadPackagedModel('houseF'),
        loadPackagedModel('sailboat'),
        loadPackagedModel('palmTall'),
        loadPackagedModel('palmBend'),
        loadPackagedModel('pineTree'),
        loadPackagedModel('rockLarge'),
        loadPackagedModel('sofaCorner'),
        loadPackagedModel('poolLounger'),
      ]);

    // Real GLB Downtown Accent Towers flanking the skyline
    const extraTowers: [number, number, number, boolean, number][] = [
      [-115, -78, 56, true, 0],
      [-40, -146, 62, false, Math.PI / 2],
      [28, -90, 50, true, Math.PI],
      [34, 38, 44, false, -Math.PI / 2],
    ];
    for (const [tx, tz, th, useA, yaw] of extraTowers) {
      const entry = useA ? skyA : skyC;
      if (!entry) continue;
      const towerMesh = clonePackagedModel(entry);
      normalizeToHeight(towerMesh, th);
      upgradePropMaterials(towerMesh, { roughness: 0.28, metalness: 0.55, envMapIntensity: 1.45 });
      towerMesh.position.set(tx, Math.max(1.2, groundHeightAt(tx, tz)), tz);
      towerMesh.rotation.y = yaw;
      scene.add(towerMesh);
    }

    // Real GLB Suburban Villas in Palm Suburbs & Casa Solis Estates
    const villaSpots: [number, number, number, boolean, number][] = [
      [-262, -118, 9.5, true, Math.PI / 2],
      [-262, 54, 10.2, false, -Math.PI / 2],
      [-355, -24, 9.2, true, 0],
      [-355, -72, 10.0, false, Math.PI],
      [-168, -104, 8.8, true, Math.PI / 2],
      [-212, 48, 9.0, false, -Math.PI / 2],
    ];
    for (const [vx, vz, vh, useA, yaw] of villaSpots) {
      const entry = useA ? houseA : houseF;
      if (!entry) continue;
      const villa = clonePackagedModel(entry);
      normalizeToHeight(villa, vh);
      upgradePropMaterials(villa, { roughness: 0.72, metalness: 0.08 });
      villa.position.set(vx, Math.max(1.2, groundHeightAt(vx, vz)), vz);
      villa.rotation.y = yaw;
      scene.add(villa);
    }

    // Real GLB Sailboats moored in Solis Bay & Marina Island Harbor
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
        bobbingProps.push({ mesh: boat, baseY: by, phase: i * 1.4 });
      });
    }

    // Real GLB Furniture inside Casa Solis patio & poolside
    const casaBaseY = Math.max(1.2, groundHeightAt(HOUSE_POS.x, HOUSE_POS.z));
    if (sofa) {
      const sMesh = clonePackagedModel(sofa);
      normalizeToHeight(sMesh, 1.15);
      upgradePropMaterials(sMesh, { roughness: 0.82, metalness: 0.04 });
      sMesh.position.set(HOUSE_POS.x + 2.5, casaBaseY + 0.28, HOUSE_POS.z + 2.2);
      sMesh.rotation.y = Math.PI / 2;
      scene.add(sMesh);
    }
    if (lounger) {
      for (let i = 0; i < 3; i++) {
        const lMesh = clonePackagedModel(lounger);
        normalizeToHeight(lMesh, 0.92);
        upgradePropMaterials(lMesh, { roughness: 0.65, metalness: 0.08 });
        lMesh.position.set(HOUSE_POS.x + 16.5, casaBaseY + 0.28, HOUSE_POS.z - 6.5 + i * 3.4);
        lMesh.rotation.y = -Math.PI / 2;
        scene.add(lMesh);
      }
    }

    // Real GLB Detailed Palm Trees along Sunset Strip, Beach, Casa Solis & Islands
    const heroPalms: [number, number, number][] = [
      [HOUSE_POS.x + 24, HOUSE_POS.z - 12, 11.5],
      [HOUSE_POS.x + 24, HOUSE_POS.z + 12, 10.8],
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
      pMesh.position.set(px, groundHeightAt(px, pz), pz);
      pMesh.rotation.y = i * 1.3;
      scene.add(pMesh);
    });

    // Real GLB Pines at Canyon Bluffs / Pine Ridge & Coastal Rocks along shoreline
    if (pine) {
      for (let i = 0; i < 18; i++) {
        const px = -230 - (i % 6) * 28;
        const pz = -265 - Math.floor(i / 6) * 30;
        const pMesh = clonePackagedModel(pine);
        normalizeToHeight(pMesh, 11.5 + (i % 4) * 2.2);
        upgradePropMaterials(pMesh, { roughness: 0.85, metalness: 0.02 });
        pMesh.position.set(px, groundHeightAt(px, pz), pz);
        pMesh.rotation.y = i * 0.9;
        scene.add(pMesh);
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
        rMesh.position.set(rx, Math.max(-0.5, groundHeightAt(rx, rz)), rz);
        rMesh.rotation.y = i * 1.7;
        scene.add(rMesh);
      });
    }
  })();

  return {
    skyMat,
    oceanMesh,
    oceanMat,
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
  };
}
