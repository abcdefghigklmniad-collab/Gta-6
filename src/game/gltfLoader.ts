import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Optional runtime hook for legally licensed CC0 GLB models downloaded from
 * Poly Pizza (poly.pizza), Quaternius (quaternius.com), or Kenney (kenney.nl).
 *
 * This loader is never invoked on startup unless explicitly enabled with a
 * valid user-provided asset URL, ensuring zero 404 console errors and full
 * offline mobile reliability.
 */
const loader = new GLTFLoader();
const cache = new Map<string, THREE.Group>();

export async function loadOptionalGlb(url: string, targetHeight?: number): Promise<THREE.Group | null> {
  if (cache.has(url)) {
    return cache.get(url)!.clone(true);
  }
  try {
    const gltf = await loader.loadAsync(url);
    const root = gltf.scene;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    if (targetHeight) {
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.001) {
        root.scale.setScalar(targetHeight / size.y);
      }
      const adjusted = new THREE.Box3().setFromObject(root);
      root.position.y -= adjusted.min.y;
    }
    cache.set(url, root);
    return root.clone(true);
  } catch {
    return null;
  }
}
