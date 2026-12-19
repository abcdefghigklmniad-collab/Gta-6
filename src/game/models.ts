import * as THREE from 'three';
import {
  CharacterStyle,
  ProtagonistId,
  PROTAGONISTS,
  VehicleKind,
  VehicleStyle,
  WeaponId,
} from './types';
import {
  clonePackagedModel,
  LoadedGlbEntry,
  normalizeVehicleToLength,
} from './gltfLoader';

export interface VehicleRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  paintMaterials: THREE.MeshPhysicalMaterial[];
  wheelMaterials: THREE.MeshStandardMaterial[];
  headlightMats: THREE.MeshBasicMaterial[];
  brakeLightMats: THREE.MeshBasicMaterial[];
  indicatorLeftMats: THREE.MeshBasicMaterial[];
  indicatorRightMats: THREE.MeshBasicMaterial[];
  headlightBeam?: THREE.SpotLight;
  policeRedLight?: THREE.MeshBasicMaterial;
  policeBlueLight?: THREE.MeshBasicMaterial;
  policeSpotRed?: THREE.PointLight;
  policeSpotBlue?: THREE.PointLight;
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  searchLightCone?: THREE.Mesh;
  contactShadow?: THREE.Mesh;
}

export interface CharacterRig {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hairGroup: THREE.Group;
  glassesGroup: THREE.Group;
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshStandardMaterial;
  weaponAnchor: THREE.Group;
  weaponMeshes: Partial<Record<WeaponId, THREE.Group>>;
  muzzleFlash: THREE.Mesh;
}

/**
 * Multi-spoke alloy wheel assembly with tire sidewall bevel and brake caliper
 */
function createWheel(
  radius: number,
  width: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  accentCaliper = '#ef4444',
): THREE.Group {
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wg.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  wg.add(rim);

  // Dark inner barrel so spokes pop in reflections
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.025, 14),
    new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.55, metalness: 0.6 }),
  );
  barrel.rotation.z = Math.PI / 2;
  wg.add(barrel);

  // 5-spoke star alloy detail
  const spokeGeo = new THREE.BoxGeometry(width + 0.04, radius * 1.12, radius * 0.12);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i / 3) * Math.PI;
    wg.add(spoke);
  }

  // Painted brake caliper peeking through
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.4, radius * 0.34, radius * 0.24),
    new THREE.MeshStandardMaterial({ color: accentCaliper, roughness: 0.32, metalness: 0.4 }),
  );
  caliper.position.set(0, radius * 0.22, -radius * 0.22);
  wg.add(caliper);

  return wg;
}

export function buildVehicleModel(
  kind: VehicleKind,
  style: VehicleStyle,
  shadowTex: THREE.Texture,
): VehicleRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  const paintMaterials: THREE.MeshPhysicalMaterial[] = [];
  const wheelMaterials: THREE.MeshStandardMaterial[] = [];
  const headlightMats: THREE.MeshBasicMaterial[] = [];
  const brakeLightMats: THREE.MeshBasicMaterial[] = [];
  const indicatorLeftMats: THREE.MeshBasicMaterial[] = [];
  const indicatorRightMats: THREE.MeshBasicMaterial[] = [];

  // High-gloss automotive clearcoat PBR paint that catches sky & sun reflections
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'police' ? '#101620' : style.paint,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.45,
  });
  paintMaterials.push(paintMat);

  const trimMat = new THREE.MeshStandardMaterial({
    color: '#171b22',
    roughness: 0.65,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e1e2e',
    metalness: 0.28,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.76,
    envMapIntensity: 1.8,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#eef2f6',
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.6,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#171a1e',
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: style.wheels,
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.5,
  });
  wheelMaterials.push(rimMat);

  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#22201e',
    roughness: 0.85,
    metalness: 0.05,
  });

  const hlMat = new THREE.MeshBasicMaterial({ color: '#fff8db' });
  const blMat = new THREE.MeshBasicMaterial({ color: '#6b0f0f' });
  const indLMat = new THREE.MeshBasicMaterial({ color: '#453200' });
  const indRMat = new THREE.MeshBasicMaterial({ color: '#453200' });
  headlightMats.push(hlMat);
  brakeLightMats.push(blMat);
  indicatorLeftMats.push(indLMat);
  indicatorRightMats.push(indRMat);

  let policeRedLight: THREE.MeshBasicMaterial | undefined;
  let policeBlueLight: THREE.MeshBasicMaterial | undefined;
  let policeSpotRed: THREE.PointLight | undefined;
  let policeSpotBlue: THREE.PointLight | undefined;
  let headlightBeam: THREE.SpotLight | undefined;
  let mainRotor: THREE.Object3D | undefined;
  let tailRotor: THREE.Object3D | undefined;
  let searchLightCone: THREE.Mesh | undefined;

  const shadowScale = kind === 'helicopter' ? 7.5 : kind === 'boat' ? 6.8 : 5.6;
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowScale * 0.64, shadowScale),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.05;
  group.add(contactShadow);

  const addLights = (w: number, len: number, yFront: number, yRear: number) => {
    const hlGeo = new THREE.BoxGeometry(0.42, 0.12, 0.08);
    [-w * 0.34, w * 0.34].forEach((x) => {
      const m = new THREE.Mesh(hlGeo, hlMat);
      m.position.set(x, yFront, len * 0.5);
      bodyGroup.add(m);
    });
    // Sleek full-width LED tail light barAccent
    const blGeo = new THREE.BoxGeometry(0.5, 0.11, 0.08);
    [-w * 0.31, w * 0.31].forEach((x) => {
      const m = new THREE.Mesh(blGeo, blMat);
      m.position.set(x, yRear, -len * 0.5);
      bodyGroup.add(m);
    });
    const indGeo = new THREE.BoxGeometry(0.14, 0.11, 0.09);
    const il = new THREE.Mesh(indGeo, indLMat);
    il.position.set(-w * 0.44, yFront - 0.02, len * 0.49);
    const ilr = new THREE.Mesh(indGeo, indLMat);
    ilr.position.set(-w * 0.44, yRear, -len * 0.49);
    const ir = new THREE.Mesh(indGeo, indRMat);
    ir.position.set(w * 0.44, yFront - 0.02, len * 0.49);
    const irr = new THREE.Mesh(indGeo, indRMat);
    irr.position.set(w * 0.44, yRear, -len * 0.49);
    bodyGroup.add(il, ilr, ir, irr);

    // Real dynamic headlight beam spotlight (switched on at dusk/night/storm)
    if (!kind.includes('boat')) {
      headlightBeam = new THREE.SpotLight('#fff1c7', 0, 48, Math.PI / 5.5, 0.55, 1.4);
      headlightBeam.position.set(0, yFront + 0.15, len * 0.48);
      headlightBeam.target.position.set(0, 0.0, len * 0.5 + 24);
      bodyGroup.add(headlightBeam);
      bodyGroup.add(headlightBeam.target);
    }
  };

  if (kind === 'sports') {
    // Sculpted ExtrudeGeometry fastback wedge silhouette with rounded bevels
    const shape = new THREE.Shape();
    shape.moveTo(-2.24, 0.28);
    shape.lineTo(2.26, 0.28);
    shape.lineTo(2.18, 0.58);
    shape.lineTo(1.22, 0.78);
    shape.lineTo(0.42, 1.24);
    shape.lineTo(-0.78, 1.26);
    shape.lineTo(-1.72, 0.88);
    shape.lineTo(-2.24, 0.74);
    shape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.76,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.11,
      bevelThickness: 0.11,
    });
    // Align X length along Z forward (+Z is nose)
    bodyGeo.center();
    bodyGeo.rotateY(-Math.PI / 2);
    const sculpted = new THREE.Mesh(bodyGeo, paintMat);
    sculpted.position.y = 0.76;
    sculpted.castShadow = true;
    sculpted.receiveShadow = true;
    bodyGroup.add(sculpted);

    // Tinted panoramic glass canopy inlay
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.36, 1.75), glassMat);
    canopy.position.set(0, 1.06, -0.18);
    bodyGroup.add(canopy);

    // Carbon side skirts, front splitter & rear diffuser
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.08, 0.4), trimMat);
    splitter.position.set(0, 0.26, 2.15);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.18, 0.26), trimMat);
    diffuser.position.set(0, 0.3, -2.22);
    bodyGroup.add(splitter, diffuser);

    // Interior cockpit bucket seats & dash
    const seatL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.48), interiorMat);
    seatL.position.set(-0.42, 0.78, -0.25);
    const seatR = seatL.clone();
    seatR.position.x = 0.42;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.44), interiorMat);
    dash.position.set(0, 0.85, 0.42);
    bodyGroup.add(seatL, seatR, dash);

    // Side mirrors
    [-1.08, 1.08].forEach((mx) => {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paintMat);
      mirror.position.set(mx, 0.94, 0.56);
      bodyGroup.add(mirror);
    });

    // GT Wing spoiler & quad chrome exhausts
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 0.34), trimMat);
    wing.position.set(0, 1.12, -2.06);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.2), trimMat);
    strutL.position.set(-0.66, 0.96, -2.0);
    const strutR = strutL.clone();
    strutR.position.x = 0.66;
    bodyGroup.add(wing, strutL, strutR);

    [-0.56, -0.4, 0.4, 0.56].forEach((ex) => {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 10), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ex, 0.34, -2.32);
      bodyGroup.add(tip);
    });

    addLights(1.98, 4.54, 0.6, 0.68);

    const wPos: [number, number, number, boolean][] = [
      [-0.98, 0.36, 1.38, true],
      [0.98, 0.36, 1.38, true],
      [-1.0, 0.36, -1.36, false],
      [1.0, 0.36, -1.36, false],
    ];
    for (const [wx, wy, wz, isFront] of wPos) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = createWheel(0.36, 0.27, rimMat, tireMat, '#f59e0b');
      pivot.add(wheel);
      group.add(pivot);
      wheels.push(wheel);
      if (isFront) frontWheelPivots.push(pivot);
    }
  } else if (kind === 'suv' || kind === 'police') {
    const isCop = kind === 'police';
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      metalness: 0.52,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.62, 4.72), paintMat);
    base.position.y = 0.68;
    base.castShadow = true;
    base.receiveShadow = true;
    bodyGroup.add(base);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.68, isCop ? 2.48 : 3.0),
      isCop ? whiteMat : paintMat,
    );
    cabin.position.set(0, 1.29, isCop ? -0.22 : -0.35);
    cabin.castShadow = true;
    bodyGroup.add(cabin);

    const glassBand = new THREE.Mesh(
      new THREE.BoxGeometry(1.94, 0.45, isCop ? 2.16 : 2.7),
      glassMat,
    );
    glassBand.position.set(0, 1.3, isCop ? -0.22 : -0.35);
    bodyGroup.add(glassBand);

    // Chrome front grille & heavy push bar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.1), chromeMat);
    grille.position.set(0, 0.72, 2.38);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.36, 0.24), trimMat);
    bumper.position.set(0, 0.66, 2.44);
    bodyGroup.add(grille, bumper);

    // Side mirrors
    [-1.12, 1.12].forEach((mx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.16), trimMat);
      m.position.set(mx, 1.12, 0.65);
      bodyGroup.add(m);
    });

    if (isCop) {
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.1, 0.3), trimMat);
      barBase.position.set(0, 1.67, -0.05);
      policeRedLight = new THREE.MeshBasicMaterial({ color: '#ff2424' });
      policeBlueLight = new THREE.MeshBasicMaterial({ color: '#2563eb' });
      const red = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.26), policeRedLight);
      red.position.set(-0.36, 1.73, -0.05);
      const blue = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.26), policeBlueLight);
      blue.position.set(0.36, 1.73, -0.05);
      bodyGroup.add(barBase, red, blue);

      policeSpotRed = new THREE.PointLight('#ff3b30', 0, 18);
      policeSpotRed.position.set(-0.6, 2.25, 0);
      policeSpotBlue = new THREE.PointLight('#3b82f6', 0, 18);
      policeSpotBlue.position.set(0.6, 2.25, 0);
      bodyGroup.add(policeSpotRed, policeSpotBlue);
    } else {
      [-0.76, 0.76].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.38), chromeMat);
        rail.position.set(rx, 1.68, -0.35);
        bodyGroup.add(rail);
      });
    }

    addLights(2.08, 4.74, 0.76, 0.8);

    const wPos: [number, number, number, boolean][] = [
      [-1.04, 0.42, 1.5, true],
      [1.04, 0.42, 1.5, true],
      [-1.04, 0.42, -1.5, false],
      [1.04, 0.42, -1.5, false],
    ];
    for (const [wx, wy, wz, isFront] of wPos) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = createWheel(isCop ? 0.39 : 0.44, 0.28, rimMat, tireMat, isCop ? '#3b82f6' : '#ef4444');
      pivot.add(wheel);
      group.add(pivot);
      wheels.push(wheel);
      if (isFront) frontWheelPivots.push(pivot);
    }
  } else if (kind === 'truck') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.56, 5.2), paintMat);
    chassis.position.y = 0.72;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyGroup.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.86, 2.12), paintMat);
    cab.position.set(0, 1.38, 0.65);
    cab.castShadow = true;
    bodyGroup.add(cab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.48, 1.72), glassMat);
    glass.position.set(0, 1.42, 0.7);
    bodyGroup.add(glass);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 2.24), trimMat);
    bed.position.set(0, 0.98, -1.35);
    const barL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 8), chromeMat);
    barL.position.set(-0.78, 1.36, -0.52);
    const barR = barL.clone();
    barR.position.x = 0.78;
    const barTop = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.62, 8), chromeMat);
    barTop.rotation.z = Math.PI / 2;
    barTop.position.set(0, 1.8, -0.52);
    bodyGroup.add(bed, barL, barR, barTop);

    addLights(2.16, 5.22, 0.8, 0.82);

    const wPos: [number, number, number, boolean][] = [
      [-1.08, 0.46, 1.66, true],
      [1.08, 0.46, 1.66, true],
      [-1.08, 0.46, -1.66, false],
      [1.08, 0.46, -1.66, false],
    ];
    for (const [wx, wy, wz, isFront] of wPos) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wheel = createWheel(0.46, 0.34, rimMat, tireMat, '#f97316');
      pivot.add(wheel);
      group.add(pivot);
      wheels.push(wheel);
      if (isFront) frontWheelPivots.push(pivot);
    }
  } else if (kind === 'motorcycle') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 1.56), paintMat);
    frame.position.set(0, 0.62, 0);
    frame.castShadow = true;
    bodyGroup.add(frame);

    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.62), paintMat);
    fairing.position.set(0, 0.84, 0.68);
    fairing.rotation.x = -0.35;
    bodyGroup.add(fairing);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.72), trimMat);
    seat.position.set(0, 0.82, -0.25);
    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), chromeMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 1.06, 0.52);
    bodyGroup.add(seat, bars);

    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.1), hlMat);
    hl.position.set(0, 0.84, 0.98);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.08), blMat);
    bl.position.set(0, 0.78, -0.96);
    bodyGroup.add(hl, bl);

    const fPivot = new THREE.Group();
    fPivot.position.set(0, 0.34, 0.78);
    const fw = createWheel(0.34, 0.14, rimMat, tireMat);
    fPivot.add(fw);
    const rw = createWheel(0.34, 0.18, rimMat, tireMat);
    rw.position.set(0, 0.34, -0.78);
    group.add(fPivot, rw);
    wheels.push(fw, rw);
    frontWheelPivots.push(fPivot);
  } else if (kind === 'boat') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.86, 5.8), paintMat);
    hull.position.set(0, 0.45, 0);
    hull.castShadow = true;
    bodyGroup.add(hull);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.62, 1.95, 4), paintMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1, 0.55, 0.52);
    bow.position.set(0, 0.48, 3.65);
    bow.castShadow = true;
    bodyGroup.add(bow);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.16, 4.45),
      new THREE.MeshStandardMaterial({ color: '#f1ede6', roughness: 0.45 }),
    );
    deck.position.set(0, 0.92, -0.2);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.46, 0.68), glassMat);
    shield.position.set(0, 1.15, 1.05);
    shield.rotation.x = -0.35;
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.95, 0.62), trimMat);
    motor.position.set(0, 0.72, -3.15);
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), hlMat);
    nav.position.set(0, 1.05, 3.9);
    bodyGroup.add(deck, shield, motor, nav);
  } else if (kind === 'helicopter') {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1.28, 18, 14), paintMat);
    pod.scale.set(0.95, 0.9, 1.68);
    pod.position.set(0, 1.45, 0.3);
    pod.castShadow = true;
    bodyGroup.add(pod);

    const glassBubble = new THREE.Mesh(new THREE.SphereGeometry(1.08, 16, 12), glassMat);
    glassBubble.scale.set(0.92, 0.72, 1.12);
    glassBubble.position.set(0, 1.52, 1.16);
    bodyGroup.add(glassBubble);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 4.25, 10), paintMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 1.65, -2.6);
    tail.castShadow = true;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.65), paintMat);
    fin.position.set(0, 2.05, -4.5);
    bodyGroup.add(tail, fin);

    [-0.95, 0.95].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), trimMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.14, 0.2);
      const st1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), trimMat);
      st1.position.set(sx, 0.62, 1.0);
      const st2 = st1.clone();
      st2.position.z = -0.6;
      bodyGroup.add(skid, st1, st2);
    });

    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.82, 0.1);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.45, 8), chromeMat);
    mast.position.y = -0.18;
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.05, 0.26), trimMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 8.0), trimMat);
    mainRotor.add(mast, b1, b2);
    bodyGroup.add(mainRotor);

    tailRotor = new THREE.Group();
    tailRotor.position.set(0.22, 2.05, -4.55);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.48, 0.14), trimMat);
    tailRotor.add(tb);
    bodyGroup.add(tailRotor);

    const coneGeo = new THREE.ConeGeometry(8.5, 30, 18, 1, true);
    coneGeo.translate(0, -15, 0);
    searchLightCone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: '#fef3c7',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    searchLightCone.position.set(0, 0.9, 1.6);
    bodyGroup.add(searchLightCone);
  }

  return {
    group,
    bodyGroup,
    wheels,
    frontWheelPivots,
    paintMaterials,
    wheelMaterials,
    headlightMats,
    brakeLightMats,
    indicatorLeftMats,
    indicatorRightMats,
    headlightBeam,
    policeRedLight,
    policeBlueLight,
    policeSpotRed,
    policeSpotBlue,
    mainRotor,
    tailRotor,
    searchLightCone,
    contactShadow,
  };
}

/**
 * Replaces a procedural vehicle's body and wheels with a real bundled CC0 GLB model
 * while preserving working dynamic headlights, police sirens/lightbars, and contact shadows.
 */
export function hydrateVehicleWithGlb(
  rig: VehicleRig,
  kind: VehicleKind,
  targetLength: number,
  entry: LoadedGlbEntry,
): void {
  if (kind === 'helicopter' || kind === 'motorcycle') return;

  const glb = clonePackagedModel(entry);
  const { wheels, frontWheelPivots, paintMaterials } = normalizeVehicleToLength(glb, targetLength);

  // Preserve dynamic SpotLight and police strobe lights attached to bodyGroup
  const keepNodes: THREE.Object3D[] = [];
  if (rig.headlightBeam) {
    keepNodes.push(rig.headlightBeam, rig.headlightBeam.target);
  }
  if (rig.policeSpotRed) keepNodes.push(rig.policeSpotRed);
  if (rig.policeSpotBlue) keepNodes.push(rig.policeSpotBlue);

  // Remove old procedural wheels attached directly to rig.group (keep contactShadow & bodyGroup)
  const toRemove: THREE.Object3D[] = [];
  for (const child of rig.group.children) {
    if (child !== rig.bodyGroup && child !== rig.contactShadow) {
      toRemove.push(child);
    }
  }
  toRemove.forEach((c) => rig.group.remove(c));

  // Clear old procedural body meshes and mount GLB + preserved lights
  rig.bodyGroup.clear();
  rig.bodyGroup.add(glb);
  keepNodes.forEach((n) => rig.bodyGroup.add(n));

  // Update wheel & steering arrays so physics spins and steers the GLB wheels
  rig.wheels.length = 0;
  rig.wheels.push(...wheels);
  rig.frontWheelPivots.length = 0;
  rig.frontWheelPivots.push(...frontWheelPivots);
  if (paintMaterials.length > 0 && kind !== 'police' && kind !== 'boat') {
    rig.paintMaterials.length = 0;
    rig.paintMaterials.push(...paintMaterials);
  }
}

function makeFaceTexture(skinColor: string, expression: 'calm' | 'intense' | 'smile'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle cheekbone warmth
  ctx.fillStyle = 'rgba(180,95,70,0.16)';
  ctx.beginPath();
  ctx.arc(32, 68, 14, 0, Math.PI * 2);
  ctx.arc(96, 68, 14, 0, Math.PI * 2);
  ctx.fill();
  // Eyes with sclera & iris glint
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(34, 46, 18, 11);
  ctx.fillRect(76, 46, 18, 11);
  ctx.fillStyle = '#1f1612';
  ctx.fillRect(40, 47, 8, 9);
  ctx.fillRect(82, 47, 8, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(42, 48, 3, 3);
  ctx.fillRect(84, 48, 3, 3);
  // Brows
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1f1612';
  ctx.beginPath();
  if (expression === 'intense') {
    ctx.moveTo(30, 36);
    ctx.lineTo(54, 42);
    ctx.moveTo(98, 36);
    ctx.lineTo(74, 42);
  } else {
    ctx.moveTo(34, 40);
    ctx.lineTo(52, 40);
    ctx.moveTo(76, 40);
    ctx.lineTo(94, 40);
  }
  ctx.stroke();
  // Mouth
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  if (expression === 'smile') {
    ctx.arc(64, 78, 16, 0.15 * Math.PI, 0.85 * Math.PI);
  } else if (expression === 'intense') {
    ctx.moveTo(50, 86);
    ctx.lineTo(78, 86);
  } else {
    ctx.moveTo(52, 84);
    ctx.lineTo(76, 82);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCharacterModel(
  protagonistId: ProtagonistId | 'ped',
  style: CharacterStyle,
  shadowTex: THREE.Texture,
  skinOverride?: string,
): CharacterRig {
  const group = new THREE.Group();
  const skin = skinOverride ?? (protagonistId === 'ped' ? '#d1a384' : PROTAGONISTS[protagonistId].skinTone);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: style.jacket,
    roughness: 0.68,
    metalness: 0.08,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: '#e7e5e4',
    roughness: 0.85,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: style.pants,
    roughness: 0.84,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skin,
    roughness: 0.6,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: style.hair,
    roughness: 0.72,
    metalness: 0.08,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.52,
    metalness: 0.1,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: makeFaceTexture(skin, 'calm'),
    roughness: 0.58,
  });

  // Soft radial contact shadow
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 }),
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  group.add(sh);

  // Layered anatomical torso group (jacket + undershirt + belt + collar)
  const torso = new THREE.Group();
  torso.position.y = 1.18;
  const core = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.34, 6, 12), jacketMat);
  core.scale.set(1.16, 1.0, 0.72);
  core.castShadow = true;
  const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.08), shirtMat);
  lapel.position.set(0, 0.04, 0.16);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.28), shoeMat);
  belt.position.set(0, -0.26, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.14, 10), skinMat);
  neck.position.set(0, 0.34, 0);
  torso.add(core, lapel, belt, neck);
  group.add(torso);

  // Contoured Head with detailed eyes/brows
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.33, 0.3),
    [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat],
  );
  head.position.y = 1.66;
  head.castShadow = true;
  group.add(head);

  // Hair styles
  const hairGroup = new THREE.Group();
  hairGroup.position.set(0, 1.66, 0);
  const topHair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.34), hairMat);
  topHair.position.y = 0.16;
  hairGroup.add(topHair);
  if (style.hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.26, 4, 8), hairMat);
    tail.position.set(0, -0.02, -0.19);
    tail.rotation.x = 0.22;
    hairGroup.add(tail);
  } else if (style.hairStyle === 'short') {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.1), hairMat);
    back.position.set(0, 0.04, -0.13);
    hairGroup.add(back);
  }
  group.add(hairGroup);

  // Reflective Aviator Sunglasses
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 1.69, 0.16);
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#090d14',
    metalness: 0.96,
    roughness: 0.08,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });
  const gl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.03), lensMat);
  gl.position.x = -0.065;
  const gr = gl.clone();
  gr.position.x = 0.065;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.03), lensMat);
  glassesGroup.add(gl, gr, bridge);
  glassesGroup.visible = style.glasses;
  group.add(glassesGroup);

  // Smooth capsule arms & legs
  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.42, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.34, 4, 8), jacketMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), skinMat);
    hand.position.y = -0.44;
    pivot.add(sleeve, hand);
    group.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.32);
  const rightArm = makeArm(0.32);

  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.88, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.56, 4, 8), pantsMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.3), shoeMat);
    shoe.position.set(0, -0.78, 0.05);
    pivot.add(leg, shoe);
    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);

  // Right-hand 3D Weapon Anchor & full arsenal meshes (protagonists only to save ped draw calls)
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.02, -0.44, 0.08);
  rightArm.add(weaponAnchor);
  const weaponMeshes: Partial<Record<WeaponId, THREE.Group>> = {};

  const flashMat = new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.95, depthWrite: false });
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), flashMat);
  muzzleFlash.scale.set(0.9, 0.9, 2.2);
  muzzleFlash.visible = false;
  weaponAnchor.add(muzzleFlash);

  if (protagonistId !== 'ped') {
    const gunMetal = new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.85, roughness: 0.25 });
    const darkPoly = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.2, roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#713f12', roughness: 0.72, metalness: 0.05 });
    const oliveMat = new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.6, metalness: 0.15 });
    const scopeGlass = new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', metalness: 0.9, roughness: 0.08, clearcoat: 1 });

    // Pistol
    const pistol = new THREE.Group();
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.28), gunMetal);
    pSlide.position.set(0, 0.04, 0.14);
    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.07), darkPoly);
    pGrip.position.set(0, -0.05, 0.05);
    pGrip.rotation.x = 0.22;
    pistol.add(pSlide, pGrip);
    pistol.visible = false;
    weaponAnchor.add(pistol);
    weaponMeshes.pistol = pistol;

    // SMG
    const smg = new THREE.Group();
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.42), darkPoly);
    sBody.position.set(0, 0.04, 0.18);
    const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), gunMetal);
    sBar.rotation.x = Math.PI / 2;
    sBar.position.set(0, 0.05, 0.44);
    const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.06), gunMetal);
    sMag.position.set(0, -0.09, 0.22);
    smg.add(sBody, sBar, sMag);
    smg.visible = false;
    weaponAnchor.add(smg);
    weaponMeshes.smg = smg;

    // Shotgun
    const shotgun = new THREE.Group();
    const shRec = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.34), gunMetal);
    shRec.position.set(0, 0.04, 0.18);
    const shBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 8), gunMetal);
    shBar.rotation.x = Math.PI / 2;
    shBar.position.set(0, 0.065, 0.48);
    const shPump = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.07, 0.18), woodMat);
    shPump.position.set(0, 0.02, 0.44);
    const shStock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.26), woodMat);
    shStock.position.set(0, 0.0, -0.08);
    shStock.rotation.x = 0.12;
    shotgun.add(shRec, shBar, shPump, shStock);
    shotgun.visible = false;
    weaponAnchor.add(shotgun);
    weaponMeshes.shotgun = shotgun;

    // Assault Carbine
    const rifle = new THREE.Group();
    const rRec = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.105, 0.48), darkPoly);
    rRec.position.set(0, 0.045, 0.22);
    const rBar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.38, 8), gunMetal);
    rBar.rotation.x = Math.PI / 2;
    rBar.position.set(0, 0.06, 0.6);
    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), gunMetal);
    rMag.position.set(0, -0.09, 0.26);
    rMag.rotation.x = 0.16;
    const rStock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.24), darkPoly);
    rStock.position.set(0, 0.02, -0.1);
    const rOptic = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.05, 0.14), gunMetal);
    rOptic.position.set(0, 0.12, 0.2);
    rifle.add(rRec, rBar, rMag, rStock, rOptic);
    rifle.visible = false;
    weaponAnchor.add(rifle);
    weaponMeshes.rifle = rifle;

    // Sniper Rifle
    const sniper = new THREE.Group();
    const snBody = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.62), oliveMat);
    snBody.position.set(0, 0.04, 0.25);
    const snBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.68, 8), gunMetal);
    snBar.rotation.x = Math.PI / 2;
    snBar.position.set(0, 0.06, 0.85);
    const snScope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.34, 10), gunMetal);
    snScope.rotation.x = Math.PI / 2;
    snScope.position.set(0, 0.135, 0.28);
    const snLens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 10), scopeGlass);
    snLens.position.set(0, 0.135, 0.455);
    sniper.add(snBody, snBar, snScope, snLens);
    sniper.visible = false;
    weaponAnchor.add(sniper);
    weaponMeshes.sniper = sniper;

    // RPG-7 Launcher
    const rpg = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1.05, 10), oliveMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.09, 0.26);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.06), woodMat);
    grip.position.set(0, -0.02, 0.28);
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.28, 10), new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.45, metalness: 0.4 }));
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(0, 0.09, 0.88);
    const flare = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.16, 10), gunMetal);
    flare.rotation.x = Math.PI / 2;
    flare.position.set(0, 0.09, -0.32);
    rpg.add(tube, grip, warhead, flare);
    rpg.visible = false;
    weaponAnchor.add(rpg);
    weaponMeshes.rpg = rpg;
  }

  return {
    group,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hairGroup,
    glassesGroup,
    jacketMat,
    pantsMat,
    hairMat,
    faceMat,
    weaponAnchor,
    weaponMeshes,
    muzzleFlash,
  };
}

export function applyCharacterStyle(rig: CharacterRig, style: CharacterStyle): void {
  rig.jacketMat.color.set(style.jacket);
  rig.pantsMat.color.set(style.pants);
  rig.hairMat.color.set(style.hair);
  rig.glassesGroup.visible = style.glasses;
}

export function setCharacterExpression(
  rig: CharacterRig,
  skinColor: string,
  expression: 'calm' | 'intense' | 'smile',
): void {
  const prev = rig.faceMat.map;
  rig.faceMat.map = makeFaceTexture(skinColor, expression);
  rig.faceMat.needsUpdate = true;
  if (prev) prev.dispose();
}

export function buildAircraftProp(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', metalness: 0.45, roughness: 0.22, clearcoat: 1 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.5, roughness: 0.28 });
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.42, 7.2, 14), bodyMat);
  fuse.rotation.x = Math.PI / 2;
  fuse.position.y = 1.6;
  fuse.castShadow = true;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.16, 1.55), bodyMat);
  wing.position.set(0, 2.35, 0.5);
  wing.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.08, 0.36), accentMat);
  stripe.position.set(0, 2.44, 0.5);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.85), accentMat);
  tail.position.set(0, 1.8, -3.1);
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 1.15), accentMat);
  vFin.position.set(0, 2.45, -3.1);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.08), new THREE.MeshStandardMaterial({ color: '#1e293b' }));
  prop.position.set(0, 1.6, 3.65);
  g.add(fuse, wing, stripe, tail, vFin, prop);
  return g;
}

export function buildSeagull(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.7), white);
  const wl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.28), white);
  wl.position.set(-0.62, 0.08, 0);
  wl.name = 'wl';
  const wr = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.28), white);
  wr.position.set(0.62, 0.08, 0);
  wr.name = 'wr';
  g.add(body, wl, wr);
  return g;
}

export function buildAlligator(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#2f4528', roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.36, 2.3), mat);
  body.position.y = 0.2;
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 1.25), mat);
  snout.position.set(0, 0.16, 1.65);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.1, 5), mat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.18, -2.0);
  g.add(body, snout, tail);
  return g;
}

export function buildDeer(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#8c6239', roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 1.32), mat);
  body.position.y = 1.05;
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.6, 0.28), mat);
  neck.position.set(0, 1.48, 0.54);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.42), mat);
  head.position.set(0, 1.78, 0.68);
  const legs = [
    [-0.18, 0.45, 0.45],
    [0.18, 0.45, 0.45],
    [-0.18, 0.45, -0.45],
    [0.18, 0.45, -0.45],
  ];
  for (const [lx, ly, lz] of legs) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.9, 0.11), mat);
    leg.position.set(lx, ly, lz);
    g.add(leg);
  }
  g.add(body, neck, head);
  return g;
}
