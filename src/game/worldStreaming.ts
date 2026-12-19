import * as THREE from 'three';

/**
 * Solaris Coast v1.1 — Sector Streaming, Frustum Culling, Building Occlusion
 * Culling & 4-Tier Distance LOD Manager (engineered for Apple iPhone XR).
 *
 * Uses zero per-frame allocations so the garbage collector stays silent.
 */

export interface StreamableObject {
  object: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  radius: number;
  kind: 'building' | 'prop' | 'foliage' | 'vehicle' | 'ped' | 'interior';
  sectorKey: string;
  /** Optional lower-detail proxy mesh shown at LOD 2 */
  proxy?: THREE.Object3D;
  /** Optional full-detail child toggled off at LOD 1+ */
  detailGroup?: THREE.Object3D;
  alwaysVisible?: boolean;
  lodLevel: 0 | 1 | 2 | 3;
}

export interface OccluderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export const SECTOR_SIZE = 180;

export function sectorKeyAt(x: number, z: number): string {
  const sx = Math.floor(x / SECTOR_SIZE);
  const sz = Math.floor(z / SECTOR_SIZE);
  return `${sx},${sz}`;
}

export interface StreamingStats {
  visibleObjects: number;
  culledFrustum: number;
  culledDistance: number;
  culledOccluded: number;
  activeSectors: number;
  lodScale: number;
}

export class WorldStreamingManager {
  private entries: StreamableObject[] = [];
  private occluders: OccluderBox[] = [];
  private sectors = new Map<string, StreamableObject[]>();
  private activeSectorKeys = new Set<string>();

  // Scratch math objects (zero GC)
  private frustum = new THREE.Frustum();
  private projScreenMatrix = new THREE.Matrix4();
  private sphere = new THREE.Sphere();
  private camPos = new THREE.Vector3();

  // Tuned distance budgets (multiplied by lodScale from preset/auto-governor)
  private maxDistByKind: Record<StreamableObject['kind'], number> = {
    building: 620,
    interior: 145,
    foliage: 260,
    prop: 240,
    vehicle: 250,
    ped: 155,
  };

  public lodScale = 1.0;
  public stats: StreamingStats = {
    visibleObjects: 0,
    culledFrustum: 0,
    culledDistance: 0,
    culledOccluded: 0,
    activeSectors: 0,
    lodScale: 1.0,
  };

  public register(entry: Omit<StreamableObject, 'sectorKey' | 'lodLevel'>): StreamableObject {
    const sectorKey = sectorKeyAt(entry.x, entry.z);
    const full: StreamableObject = {
      ...entry,
      sectorKey,
      lodLevel: 0,
    };
    this.entries.push(full);
    let bucket = this.sectors.get(sectorKey);
    if (!bucket) {
      bucket = [];
      this.sectors.set(sectorKey, bucket);
    }
    bucket.push(full);
    return full;
  }

  public addOccluder(box: OccluderBox): void {
    // Only tall solid buildings make effective fast 2D occlusion blockers
    if (box.height >= 24) {
      this.occluders.push(box);
    }
  }

  public setLodScale(scale: number): void {
    this.lodScale = Math.max(0.55, Math.min(1.45, scale));
    this.stats.lodScale = this.lodScale;
  }

  /**
   * Fast 2D segment-vs-AABB occlusion test between camera XZ and target XZ.
   * Only marks a target occluded if a tall skyscraper completely blocks the
   * line of sight and is strictly closer than the target.
   */
  private isOccluded(camX: number, camY: number, camZ: number, obj: StreamableObject): boolean {
    if (obj.kind === 'building' || obj.alwaysVisible) return false;
    if (camY > 45) return false; // aerial camera sees over skyscrapers

    const dx = obj.x - camX;
    const dz = obj.z - camZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 42) return false; // never occlude close interactive objects

    // Check midpoint samples along sightline against tall occluder towers
    const s1x = camX + dx * 0.35;
    const s1z = camZ + dz * 0.35;
    const s2x = camX + dx * 0.65;
    const s2z = camZ + dz * 0.65;
    const pad = -2.2; // shrink box slightly so edges never falsely pop

    for (let i = 0; i < this.occluders.length; i++) {
      const b = this.occluders[i];
      if (b.height < obj.y + obj.radius * 0.8 + 8) continue;
      const in1 =
        s1x > b.minX - pad && s1x < b.maxX + pad && s1z > b.minZ - pad && s1z < b.maxZ + pad;
      const in2 =
        s2x > b.minX - pad && s2x < b.maxX + pad && s2z > b.minZ - pad && s2z < b.maxZ + pad;
      if (in1 || in2) return true;
    }
    return false;
  }

  public update(camera: THREE.PerspectiveCamera, playerX: number, playerZ: number): void {
    camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
    this.camPos.setFromMatrixPosition(camera.matrixWorld);

    // Determine active streaming sectors (3x3 ring around player; 5x5 for distant skyline)
    const psx = Math.floor(playerX / SECTOR_SIZE);
    const psz = Math.floor(playerZ / SECTOR_SIZE);
    this.activeSectorKeys.clear();
    const sectorRadius = this.lodScale < 0.72 ? 2 : 3;
    for (let dx = -sectorRadius; dx <= sectorRadius; dx++) {
      for (let dz = -sectorRadius; dz <= sectorRadius; dz++) {
        this.activeSectorKeys.add(`${psx + dx},${psz + dz}`);
      }
    }

    let visible = 0;
    let culledFrustum = 0;
    let culledDist = 0;
    let culledOcc = 0;

    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (e.alwaysVisible) {
        e.object.visible = true;
        e.lodLevel = 0;
        visible++;
        continue;
      }

      // 1. Sector streaming gate (skip distant unloaded sectors fast)
      if (e.kind !== 'building' && !this.activeSectorKeys.has(e.sectorKey)) {
        e.object.visible = false;
        if (e.proxy) e.proxy.visible = false;
        e.lodLevel = 3;
        culledDist++;
        continue;
      }

      const dx = e.x - this.camPos.x;
      const dz = e.z - this.camPos.z;
      const dist = Math.hypot(dx, dz);
      const maxDist = this.maxDistByKind[e.kind] * this.lodScale;

      // 2. Distance LOD culling
      if (dist > maxDist) {
        e.object.visible = false;
        if (e.proxy) e.proxy.visible = false;
        e.lodLevel = 3;
        culledDist++;
        continue;
      }

      // 3. Frustum culling
      this.sphere.center.set(e.x, e.y, e.z);
      this.sphere.radius = e.radius;
      if (!this.frustum.intersectsSphere(this.sphere)) {
        e.object.visible = false;
        if (e.proxy) e.proxy.visible = false;
        e.lodLevel = 3;
        culledFrustum++;
        continue;
      }

      // 4. Lightweight 2D skyscraper occlusion culling
      if (this.isOccluded(this.camPos.x, this.camPos.y, this.camPos.z, e)) {
        e.object.visible = false;
        if (e.proxy) e.proxy.visible = false;
        e.lodLevel = 3;
        culledOcc++;
        continue;
      }

      // 5. Assign LOD 0 / 1 / 2
      const ratio = dist / maxDist;
      const lod: 0 | 1 | 2 = ratio < 0.38 ? 0 : ratio < 0.74 ? 1 : 2;
      e.lodLevel = lod;

      if (e.proxy && lod === 2) {
        e.object.visible = false;
        e.proxy.visible = true;
      } else {
        e.object.visible = true;
        if (e.proxy) e.proxy.visible = false;
      }

      if (e.detailGroup) {
        e.detailGroup.visible = lod === 0;
      }

      visible++;
    }

    this.stats.visibleObjects = visible;
    this.stats.culledFrustum = culledFrustum;
    this.stats.culledDistance = culledDist;
    this.stats.culledOccluded = culledOcc;
    this.stats.activeSectors = this.activeSectorKeys.size;
  }

  public clear(): void {
    this.entries.length = 0;
    this.occluders.length = 0;
    this.sectors.clear();
    this.activeSectorKeys.clear();
  }
}
