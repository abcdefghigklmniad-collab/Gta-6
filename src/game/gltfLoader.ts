import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/**
 * Bundled local GLB/glTF Asset Pipeline for Solaris Coast v1.0.
 *
 * All models live inside /public/models/ (copied into /dist/models/ by Vite
 * and bundled inside the iOS .ipa Payload/App.app/public/models/), ensuring
 * zero external runtime network requests, zero CORS failures, and 100%
 * offline reliability inside Capacitor iOS WebView.
 *
 * Full source URLs, licenses (CC0-1.0 / CC-BY-4.0), and attribution notices
 * are recorded in ASSET_MANIFEST.md.
 */

export interface LoadedGlbEntry {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export const PACKAGED_MODEL_PATHS = {
  sports: '/models/car/sedan-sports.glb',
  suv: '/models/car/suv-luxury.glb',
  truck: '/models/car/truck.glb',
  police: '/models/car/police.glb',
  taxi: '/models/car/taxi.glb',
  van: '/models/car/van.glb',
  boat: '/models/watercraft/boat-speed-a.glb',
  sailboat: '/models/watercraft/boat-sail-a.glb',
  skyscraperA: '/models/commercial/skyscraper-a.glb',
  skyscraperB: '/models/commercial/skyscraper-b.glb',
  skyscraperC: '/models/commercial/skyscraper-c.glb',
  skyscraperD: '/models/commercial/skyscraper-d.glb',
  skyscraperE: '/models/commercial/skyscraper-e.glb',
  shopA: '/models/commercial/shop-a.glb',
  shopB: '/models/commercial/shop-b.glb',
  awning: '/models/commercial/awning.glb',
  houseA: '/models/suburban/house-a.glb',
  houseB: '/models/suburban/house-b.glb',
  houseD: '/models/suburban/house-d.glb',
  houseF: '/models/suburban/house-f.glb',
  houseK: '/models/suburban/house-k.glb',
  planter: '/models/suburban/planter.glb',
  warehouseA: '/models/industrial/warehouse-a.glb',
  warehouseB: '/models/industrial/warehouse-b.glb',
  industrialTank: '/models/industrial/tank.glb',
  chimney: '/models/industrial/chimney.glb',
  lampCurved: '/models/roads/lamp-curved.glb',
  lampDouble: '/models/roads/lamp-double.glb',
  barrier: '/models/roads/barrier.glb',
  signHighway: '/models/roads/sign-highway.glb',
  palmTall: '/models/palm-tall.glb',
  palmBend: '/models/palm-bend.glb',
  pineTree: '/models/pine-tree.glb',
  treeOak: '/models/tree-oak.glb',
  bushLarge: '/models/bush-large.glb',
  rockLarge: '/models/rock-large.glb',
  sofaCorner: '/models/sofa-corner.glb',
  poolLounger: '/models/pool-lounger.glb',
  bedDouble: '/models/furniture/bed-double.glb',
  kitchenFridge: '/models/furniture/kitchen-fridge.glb',
  kitchenStove: '/models/furniture/kitchen-stove.glb',
  kitchenCabinet: '/models/furniture/kitchen-cabinet.glb',
  tableCoffee: '/models/furniture/table-coffee.glb',
  tvModern: '/models/furniture/tv-modern.glb',
  toilet: '/models/furniture/toilet.glb',
  bathtub: '/models/furniture/bathtub.glb',
  pottedPlant: '/models/furniture/potted-plant.glb',
  chairModern: '/models/furniture/chair-modern.glb',
  tableDining: '/models/furniture/table-dining.glb',
  lampFloor: '/models/furniture/lamp-floor.glb',
  humanWalk: '/models/cesium-man.glb',
} as const;

export type PackagedModelKey = keyof typeof PACKAGED_MODEL_PATHS;

const loader = new GLTFLoader();
const entryCache = new Map<string, LoadedGlbEntry>();
const pendingCache = new Map<string, Promise<LoadedGlbEntry | null>>();

export async function loadOptionalGlb(url: string, targetHeight?: number): Promise<THREE.Group | null> {
  const entry = await loadGlbEntry(url);
  if (!entry) return null;
  const clone = entry.scene.clone(true);
  if (targetHeight) {
    normalizeToHeight(clone, targetHeight);
  }
  return clone;
}

export async function loadGlbEntry(url: string): Promise<LoadedGlbEntry | null> {
  const existing = entryCache.get(url);
  if (existing) return existing;

  const inflight = pendingCache.get(url);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const gltf = await loader.loadAsync(url);
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
      const entry: LoadedGlbEntry = {
        scene: gltf.scene,
        animations: gltf.animations ?? [],
      };
      entryCache.set(url, entry);
      return entry;
    } catch {
      return null;
    } finally {
      pendingCache.delete(url);
    }
  })();

  pendingCache.set(url, promise);
  return promise;
}

export function loadPackagedModel(key: PackagedModelKey): Promise<LoadedGlbEntry | null> {
  return loadGlbEntry(PACKAGED_MODEL_PATHS[key]);
}

export function clonePackagedModel(entry: LoadedGlbEntry, skinned = false): THREE.Group {
  if (skinned) {
    return SkeletonUtils.clone(entry.scene) as THREE.Group;
  }
  return entry.scene.clone(true);
}

/**
 * Scales a model so its bounding box height matches targetHeight,
 * centers X/Z at 0, and seats min.y flush at 0.
 */
export function normalizeToHeight(root: THREE.Object3D, targetHeight: number): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  if (size.y > 0.001) {
    root.scale.multiplyScalar(targetHeight / size.y);
  }
  root.updateMatrixWorld(true);
  const adjusted = new THREE.Box3().setFromObject(root);
  adjusted.getCenter(center);
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= adjusted.min.y;
  root.updateMatrixWorld(true);
  return adjusted;
}

/**
 * Scales a vehicle/watercraft GLB to target length along Z, seats bottom at Y=0,
 * and auto-orients front wheels toward +Z (matching Solaris Coast driving physics).
 */
export function normalizeVehicleToLength(root: THREE.Object3D, targetLength: number): {
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  paintMaterials: THREE.MeshPhysicalMaterial[];
} {
  // Detect forward orientation via Kenney node naming (`wheel-front-*` vs `wheel-back-*`)
  let frontZ = 0;
  let backZ = 0;
  let hasFront = false;
  let hasBack = false;
  const wheelNodes: { node: THREE.Object3D; isFront: boolean }[] = [];

  root.updateMatrixWorld(true);
  const wp = new THREE.Vector3();
  root.traverse((obj) => {
    const n = obj.name.toLowerCase();
    if (n.includes('wheel') && !n.includes('debris')) {
      obj.getWorldPosition(wp);
      const isFront = n.includes('front');
      const isBack = n.includes('back') || n.includes('rear');
      if (isFront) {
        frontZ += wp.z;
        hasFront = true;
      } else if (isBack) {
        backZ += wp.z;
        hasBack = true;
      }
      if (isFront || isBack) {
        wheelNodes.push({ node: obj, isFront });
      }
    }
  });

  // If front wheels sit at lower Z than back wheels, rotate 180 deg so nose points +Z
  if (hasFront && hasBack && frontZ < backZ) {
    root.rotation.y += Math.PI;
    root.updateMatrixWorld(true);
  }

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxHoriz = Math.max(size.x, size.z);
  if (size.x > size.z * 1.15) {
    // Rotate X-aligned vehicle to Z-aligned
    root.rotation.y += Math.PI / 2;
    root.updateMatrixWorld(true);
  }
  if (maxHoriz > 0.001) {
    root.scale.multiplyScalar(targetLength / maxHoriz);
  }

  root.updateMatrixWorld(true);
  const adjusted = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  adjusted.getCenter(center);
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= adjusted.min.y;
  root.updateMatrixWorld(true);

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  const paintMaterials: THREE.MeshPhysicalMaterial[] = [];

  // Upgrade materials to glossy automotive clearcoat PBR that reflects sunset sky & city lights
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const base = mesh.material as THREE.MeshStandardMaterial & { isMeshBasicMaterial?: boolean };
      if (base && (base.isMeshStandardMaterial || base.isMeshBasicMaterial)) {
        const phys = new THREE.MeshPhysicalMaterial({
          map: base.map ?? null,
          color: base.color ? base.color.clone() : new THREE.Color('#ffffff'),
          metalness: obj.name.toLowerCase().includes('wheel') ? 0.25 : 0.42,
          roughness: obj.name.toLowerCase().includes('wheel') ? 0.65 : 0.22,
          clearcoat: obj.name.toLowerCase().includes('wheel') ? 0.0 : 1.0,
          clearcoatRoughness: 0.07,
          reflectivity: 1.0,
          envMapIntensity: 1.55,
        });
        if (phys.map) {
          phys.map.colorSpace = THREE.SRGBColorSpace;
          phys.map.needsUpdate = true;
        }
        mesh.material = phys;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (!obj.name.toLowerCase().includes('wheel')) {
          paintMaterials.push(phys);
        }
      }
    }
  });

  for (const w of wheelNodes) {
    wheels.push(w.node);
    if (w.isFront) {
      // Wrap each front wheel in a pivot at its local origin for smooth steering
      if (w.node.parent) {
        const pivot = new THREE.Group();
        pivot.position.copy(w.node.position);
        const parent = w.node.parent;
        parent.remove(w.node);
        w.node.position.set(0, 0, 0);
        pivot.add(w.node);
        parent.add(pivot);
        frontWheelPivots.push(pivot);
      }
    }
  }

  return { wheels, frontWheelPivots, paintMaterials };
}

/**
 * Enhances a loaded architectural/prop GLB with grounded shadow flags and crisp PBR response.
 */
export function upgradePropMaterials(root: THREE.Object3D, opts?: { roughness?: number; metalness?: number; envMapIntensity?: number }): void {
  const roughness = opts?.roughness ?? 0.68;
  const metalness = opts?.metalness ?? 0.12;
  const envMapIntensity = opts?.envMapIntensity ?? 1.25;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && mat.isMeshStandardMaterial) {
        const cloned = mat.clone();
        cloned.roughness = roughness;
        cloned.metalness = metalness;
        cloned.envMapIntensity = envMapIntensity;
        if (cloned.map) cloned.map.colorSpace = THREE.SRGBColorSpace;
        mesh.material = cloned;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
}
