import * as THREE from 'three';

export interface TextureBundle {
  road: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  swamp: THREE.CanvasTexture;
  tarmac: THREE.CanvasTexture;
  skyscraperGlass: THREE.CanvasTexture;
  skyscraperNight: THREE.CanvasTexture;
  decoHotel: THREE.CanvasTexture;
  residentialWall: THREE.CanvasTexture;
  industrialMetal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  rainDrop: THREE.CanvasTexture;
  spark: THREE.CanvasTexture;
  smoke: THREE.CanvasTexture;
  skidMark: THREE.CanvasTexture;
  poolTile: THREE.CanvasTexture;
  marbleDeck: THREE.CanvasTexture;
  fireball: THREE.CanvasTexture;
  footprint: THREE.CanvasTexture;
  tireTrackSand: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  hardwood: THREE.CanvasTexture;
  dinerTile: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): TextureBundle {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const all: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. High-detail Road Asphalt with aggregate grain, tire wear & crosswalk accents
  const [roadC, roadCtx] = makeCanvas(512, 512);
  roadCtx.fillStyle = '#252930';
  roadCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 28);
    roadCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    roadCtx.fillRect(x, y, 2, 2);
  }
  // Subtle micro-cracks & aggregate patches
  roadCtx.strokeStyle = 'rgba(10,12,15,0.4)';
  roadCtx.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    roadCtx.beginPath();
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    roadCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 32;
      cy += Math.random() * 26;
      roadCtx.lineTo(cx, cy);
    }
    roadCtx.stroke();
  }
  // Dark tire wear polish strips
  roadCtx.fillStyle = 'rgba(14, 16, 20, 0.34)';
  roadCtx.fillRect(98, 0, 58, 512);
  roadCtx.fillRect(356, 0, 58, 512);
  // Edge lines
  roadCtx.fillStyle = '#e5e7eb';
  roadCtx.fillRect(16, 0, 9, 512);
  roadCtx.fillRect(487, 0, 9, 512);
  // Double amber centerlines
  roadCtx.fillStyle = '#eab308';
  roadCtx.fillRect(245, 0, 6, 512);
  roadCtx.fillRect(261, 0, 6, 512);
  // Crisp dashed lane dividers
  roadCtx.fillStyle = 'rgba(241, 245, 249, 0.8)';
  for (let y = 14; y < 512; y += 96) {
    roadCtx.fillRect(128, y, 5, 44);
    roadCtx.fillRect(379, y, 5, 44);
  }
  const road = track(configureColorTexture(roadC, maxAniso, 1, 1));

  // Road roughness map (smooth wet-look tire polish + rough aggregate)
  const [rrC, rrCtx] = makeCanvas(256, 256);
  rrCtx.fillStyle = '#c4c4c4';
  rrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const g = 135 + Math.floor(Math.random() * 88);
    rrCtx.fillStyle = `rgb(${g},${g},${g})`;
    rrCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  rrCtx.fillStyle = 'rgba(65,65,65,0.52)';
  rrCtx.fillRect(48, 0, 32, 256);
  rrCtx.fillRect(176, 0, 32, 256);
  // Subtle puddle pockets for realistic specular breakup
  for (let i = 0; i < 5; i++) {
    const pg = rrCtx.createRadialGradient(
      30 + Math.random() * 196,
      30 + Math.random() * 196,
      4,
      30 + Math.random() * 196,
      30 + Math.random() * 196,
      28,
    );
    pg.addColorStop(0, 'rgba(30,30,30,0.45)');
    pg.addColorStop(1, 'rgba(120,120,120,0)');
    rrCtx.fillStyle = pg;
    rrCtx.fillRect(0, 0, 256, 256);
  }
  const roadRoughness = track(configureDataTexture(rrC, maxAniso, 1, 1));

  // Road bump map for grazing-angle sunlight relief
  const [rbC, rbCtx] = makeCanvas(256, 256);
  rbCtx.fillStyle = '#808080';
  rbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5500; i++) {
    const g = 90 + Math.floor(Math.random() * 80);
    rbCtx.fillStyle = `rgb(${g},${g},${g})`;
    rbCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const roadBump = track(configureDataTexture(rbC, maxAniso, 1, 1));

  // 2. Sidewalk concrete pavers
  const [swC, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#ccc5ba';
  swCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 186 + Math.floor(Math.random() * 26);
    swCtx.fillStyle = `rgb(${v},${v - 5},${v - 11})`;
    swCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  swCtx.strokeStyle = 'rgba(85, 78, 68, 0.38)';
  swCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    swCtx.beginPath();
    swCtx.moveTo(i, 0);
    swCtx.lineTo(i, 256);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, i);
    swCtx.lineTo(256, i);
    swCtx.stroke();
  }
  const sidewalk = track(configureColorTexture(swC, maxAniso, 1, 1));

  // 3. Coastal golden sand
  const [saC, saCtx] = makeCanvas(256, 256);
  saCtx.fillStyle = '#e4cfa8';
  saCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4800; i++) {
    const r = 208 + Math.floor(Math.random() * 38);
    const g = 184 + Math.floor(Math.random() * 36);
    const b = 140 + Math.floor(Math.random() * 30);
    saCtx.fillStyle = `rgb(${r},${g},${b})`;
    saCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  saCtx.fillStyle = 'rgba(175, 145, 102, 0.16)';
  for (let y = 0; y < 256; y += 20) {
    saCtx.fillRect(0, y + Math.sin(y) * 3, 256, 5);
  }
  const sand = track(configureColorTexture(saC, maxAniso, 24, 24));

  // 4. Coastal park grass
  const [grC, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#4f7a41';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const r = 58 + Math.floor(Math.random() * 40);
    const g = 104 + Math.floor(Math.random() * 46);
    const b = 45 + Math.floor(Math.random() * 28);
    grCtx.fillStyle = `rgb(${r},${g},${b})`;
    grCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const grass = track(configureColorTexture(grC, maxAniso, 24, 24));

  // 5. Bayou swamp mud/moss
  const [swpC, swpCtx] = makeCanvas(256, 256);
  swpCtx.fillStyle = '#424b33';
  swpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const r = 48 + Math.floor(Math.random() * 34);
    const g = 64 + Math.floor(Math.random() * 38);
    const b = 38 + Math.floor(Math.random() * 24);
    swpCtx.fillStyle = `rgb(${r},${g},${b})`;
    swpCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const swamp = track(configureColorTexture(swpC, maxAniso, 10, 10));

  // 6. Airport tarmac
  const [tmC, tmCtx] = makeCanvas(512, 512);
  tmCtx.fillStyle = '#363b42';
  tmCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const v = 44 + Math.floor(Math.random() * 22);
    tmCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    tmCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  tmCtx.fillStyle = '#f3f4f6';
  for (let y = 32; y < 512; y += 110) {
    tmCtx.fillRect(246, y, 20, 62);
  }
  tmCtx.fillRect(22, 0, 10, 512);
  tmCtx.fillRect(480, 0, 10, 512);
  const tarmac = track(configureColorTexture(tmC, maxAniso, 1, 5));

  // 7. Reflective Glass Skyscraper Curtain Wall with sky reflection bands
  const [skC, skCtx] = makeCanvas(256, 512);
  const skyReflect = skCtx.createLinearGradient(0, 0, 0, 512);
  skyReflect.addColorStop(0, '#5a94bc');
  skyReflect.addColorStop(0.45, '#2b4f6e');
  skyReflect.addColorStop(0.72, '#1d364c');
  skyReflect.addColorStop(1, '#3d4c5c');
  skCtx.fillStyle = skyReflect;
  skCtx.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 12; col++) {
      const h = hash2D(col, row);
      const x = col * 21 + 2;
      const y = row * 16 + 2;
      if (h > 0.78) {
        skCtx.fillStyle = 'rgba(186, 230, 253, 0.52)';
      } else if (h > 0.42) {
        skCtx.fillStyle = 'rgba(56, 103, 138, 0.5)';
      } else {
        skCtx.fillStyle = 'rgba(18, 34, 48, 0.65)';
      }
      skCtx.fillRect(x, y, 17, 12);
      // Warm interior blinds glint
      if (h > 0.86) {
        skCtx.fillStyle = 'rgba(255, 215, 160, 0.55)';
        skCtx.fillRect(x + 2, y + 5, 13, 4);
      }
    }
    skCtx.fillStyle = '#142230';
    skCtx.fillRect(0, row * 16, 256, 2);
  }
  const skyscraperGlass = track(configureColorTexture(skC, maxAniso, 1, 1));

  // 8. Glass skyscraper emissive window map (crisp warm/cool night glow)
  const [sknC, sknCtx] = makeCanvas(256, 512);
  sknCtx.fillStyle = '#000000';
  sknCtx.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 12; col++) {
      const h = hash2D(col + 17, row + 9);
      if (h > 0.64) {
        sknCtx.fillStyle = h > 0.86 ? '#ffcb77' : h > 0.74 ? '#a9dcff' : '#7eb6da';
        sknCtx.fillRect(col * 21 + 3, row * 16 + 3, 15, 10);
      }
    }
  }
  const skyscraperNight = track(configureColorTexture(sknC, maxAniso, 1, 1));

  // 9. Art Deco hotel / nightclub facade
  const [dcC, dcCtx] = makeCanvas(256, 256);
  dcCtx.fillStyle = '#f4ece1';
  dcCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    dcCtx.fillStyle = 'rgba(20, 184, 166, 0.3)';
    dcCtx.fillRect(0, row * 32, 256, 3);
    for (let col = 0; col < 6; col++) {
      const x = col * 42 + 8;
      const y = row * 32 + 7;
      dcCtx.fillStyle = '#1e3447';
      dcCtx.fillRect(x, y, 26, 18);
      dcCtx.fillStyle = 'rgba(255, 212, 162, 0.3)';
      dcCtx.fillRect(x + 2, y + 2, 10, 14);
      dcCtx.fillStyle = '#ffffff';
      dcCtx.fillRect(x - 3, y + 18, 32, 4);
    }
  }
  const decoHotel = track(configureColorTexture(dcC, maxAniso, 1, 1));

  // 10. Residential stucco facade
  const [rwC, rwCtx] = makeCanvas(256, 256);
  rwCtx.fillStyle = '#e7dfd3';
  rwCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const v = 212 + Math.floor(Math.random() * 24);
    rwCtx.fillStyle = `rgba(${v},${v - 6},${v - 14},0.55)`;
    rwCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  for (let col = 0; col < 3; col++) {
    rwCtx.fillStyle = '#253646';
    rwCtx.fillRect(col * 82 + 24, 62, 34, 42);
    rwCtx.fillStyle = '#89b4cf';
    rwCtx.fillRect(col * 82 + 27, 65, 13, 36);
    rwCtx.fillStyle = '#c8bfb2';
    rwCtx.fillRect(col * 82 + 22, 104, 38, 6);
  }
  const residentialWall = track(configureColorTexture(rwC, maxAniso, 1, 1));

  // 11. Industrial corrugated metal
  const [imC, imCtx] = makeCanvas(256, 256);
  imCtx.fillStyle = '#5c6670';
  imCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    imCtx.fillStyle = 'rgba(255,255,255,0.1)';
    imCtx.fillRect(x, 0, 4, 256);
    imCtx.fillStyle = 'rgba(0,0,0,0.18)';
    imCtx.fillRect(x + 6, 0, 4, 256);
  }
  imCtx.fillStyle = 'rgba(130, 82, 54, 0.2)';
  imCtx.fillRect(0, 196, 256, 60);
  const industrialMetal = track(configureColorTexture(imC, maxAniso, 2, 1));

  // 12. Water normal-like ripple texture
  const [wnC, wnCtx] = makeCanvas(256, 256);
  wnCtx.fillStyle = '#8080ff';
  wnCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const a = Math.sin((x / 256) * Math.PI * 10 + Math.cos((y / 256) * Math.PI * 8));
      const b = Math.cos((y / 256) * Math.PI * 12 - Math.sin((x / 256) * Math.PI * 6));
      const nx = Math.floor(128 + a * 34);
      const ny = Math.floor(128 + b * 34);
      wnCtx.fillStyle = `rgb(${nx},${ny},255)`;
      wnCtx.fillRect(x, y, 2, 2);
    }
  }
  const waterNormal = track(configureDataTexture(wnC, maxAniso, 32, 32));

  // 13. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configureColorTexture(csC, 1, 1, 1, false));

  // 14. Rain drop streak
  const [rdC, rdCtx] = makeCanvas(16, 64);
  const rGrad = rdCtx.createLinearGradient(0, 0, 0, 64);
  rGrad.addColorStop(0, 'rgba(200,225,255,0)');
  rGrad.addColorStop(0.5, 'rgba(215,235,255,0.68)');
  rGrad.addColorStop(1, 'rgba(255,255,255,0.92)');
  rdCtx.fillStyle = rGrad;
  rdCtx.fillRect(6, 0, 4, 64);
  const rainDrop = track(configureColorTexture(rdC, 1, 1, 1, false));

  // 15. Spark particle
  const [spC, spCtx] = makeCanvas(64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,252,215,1)');
  spGrad.addColorStop(0.42, 'rgba(255,155,40,0.9)');
  spGrad.addColorStop(1, 'rgba(255,90,10,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const spark = track(configureColorTexture(spC, 1, 1, 1, false));

  // 16. Smoke / Drift tire smoke puff
  const [smC, smCtx] = makeCanvas(64, 64);
  const smGrad = smCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  smGrad.addColorStop(0, 'rgba(205,210,218,0.58)');
  smGrad.addColorStop(0.6, 'rgba(135,142,150,0.24)');
  smGrad.addColorStop(1, 'rgba(90,96,104,0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 64, 64);
  const smoke = track(configureColorTexture(smC, 1, 1, 1, false));

  // 17. Tire skid mark decal
  const [skmC, skmCtx] = makeCanvas(64, 64);
  skmCtx.fillStyle = 'rgba(12,14,18,0.55)';
  skmCtx.fillRect(8, 0, 14, 64);
  skmCtx.fillRect(42, 0, 14, 64);
  const skidMark = track(configureColorTexture(skmC, maxAniso, 1, 1, false));

  // 18. Turquoise swimming pool mosaic tile
  const [ptC, ptCtx] = makeCanvas(256, 256);
  ptCtx.fillStyle = '#0891b2';
  ptCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const n = hash2D(x, y);
      ptCtx.fillStyle = n > 0.65 ? '#22d3ee' : n > 0.3 ? '#06b6d4' : '#0284c7';
      ptCtx.fillRect(x + 2, y + 2, 28, 28);
    }
  }
  const poolTile = track(configureColorTexture(ptC, maxAniso, 3, 2));

  // 19. Warm travertine marble deck tiles (Casa Solis patio & driveway)
  const [mdC, mdCtx] = makeCanvas(256, 256);
  mdCtx.fillStyle = '#d6cfc2';
  mdCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const shade = 212 + Math.floor((hash2D(x * 0.5, y * 0.5) - 0.5) * 24);
      mdCtx.fillStyle = `rgb(${shade},${shade - 6},${shade - 15})`;
      mdCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const marbleDeck = track(configureColorTexture(mdC, maxAniso, 5, 5));

  // 20. Fiery explosion blast sprite
  const [fbC, fbCtx] = makeCanvas(128, 128);
  const fGrad = fbCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  fGrad.addColorStop(0, 'rgba(255,255,220,1)');
  fGrad.addColorStop(0.28, 'rgba(255,190,65,0.95)');
  fGrad.addColorStop(0.62, 'rgba(235,72,20,0.78)');
  fGrad.addColorStop(1, 'rgba(40,12,8,0)');
  fbCtx.fillStyle = fGrad;
  fbCtx.fillRect(0, 0, 128, 128);
  const fireball = track(configureColorTexture(fbC, 1, 1, 1, false));

  // 21. Sand Footprint decal (soft depressed oval impression)
  const [fpC, fpCtx] = makeCanvas(64, 64);
  const fpGrad = fpCtx.createRadialGradient(32, 30, 4, 32, 32, 20);
  fpGrad.addColorStop(0, 'rgba(110,82,48,0.62)');
  fpGrad.addColorStop(0.68, 'rgba(135,104,64,0.38)');
  fpGrad.addColorStop(1, 'rgba(135,104,64,0)');
  fpCtx.fillStyle = fpGrad;
  fpCtx.save();
  fpCtx.scale(0.62, 1.15);
  fpCtx.fillRect(0, 0, 110, 64);
  fpCtx.restore();
  const footprint = track(configureColorTexture(fpC, 1, 1, 1, false));

  // 22. Sand / Mud Tire Track decal
  const [ttC, ttCtx] = makeCanvas(64, 64);
  ttCtx.fillStyle = 'rgba(105,80,50,0.45)';
  ttCtx.fillRect(8, 0, 14, 64);
  ttCtx.fillRect(42, 0, 14, 64);
  ttCtx.fillStyle = 'rgba(65,45,25,0.48)';
  for (let y = 0; y < 64; y += 10) {
    ttCtx.fillRect(8, y, 14, 3);
    ttCtx.fillRect(42, y, 14, 3);
  }
  const tireTrackSand = track(configureColorTexture(ttC, maxAniso, 1, 1, false));

  // 23. Expanding Water Splash Ripple Ring
  const [wrC, wrCtx] = makeCanvas(128, 128);
  wrCtx.strokeStyle = 'rgba(225,245,255,0.82)';
  wrCtx.lineWidth = 6;
  wrCtx.beginPath();
  wrCtx.arc(64, 64, 46, 0, Math.PI * 2);
  wrCtx.stroke();
  wrCtx.strokeStyle = 'rgba(186,230,253,0.45)';
  wrCtx.lineWidth = 4;
  wrCtx.beginPath();
  wrCtx.arc(64, 64, 30, 0, Math.PI * 2);
  wrCtx.stroke();
  const waterRipple = track(configureColorTexture(wrC, 1, 1, 1, false));

  // 24. Warm Oak Hardwood Interior Planks (Casa Solis)
  const [hwC, hwCtx] = makeCanvas(256, 256);
  hwCtx.fillStyle = '#8b6340';
  hwCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shade = Math.floor((hash2D(1, y) - 0.5) * 28);
    hwCtx.fillStyle = `rgb(${142 + shade},${101 + Math.floor(shade * 0.7)},${66 + Math.floor(shade * 0.5)})`;
    hwCtx.fillRect(0, y + 1, 256, 30);
    hwCtx.fillStyle = 'rgba(42,26,14,0.35)';
    hwCtx.fillRect(0, y, 256, 2);
  }
  const hardwood = track(configureColorTexture(hwC, maxAniso, 4, 4));

  // 25. Retro Coastal Diner Checkered Floor Tile
  const [dtC, dtCtx] = makeCanvas(256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      dtCtx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#f1ede6' : '#1e293b';
      dtCtx.fillRect(x, y, 32, 32);
    }
  }
  const dinerTile = track(configureColorTexture(dtC, maxAniso, 3, 2));

  return {
    road,
    roadRoughness,
    roadBump,
    sidewalk,
    sand,
    grass,
    swamp,
    tarmac,
    skyscraperGlass,
    skyscraperNight,
    decoHotel,
    residentialWall,
    industrialMetal,
    waterNormal,
    contactShadow,
    rainDrop,
    spark,
    smoke,
    skidMark,
    poolTile,
    marbleDeck,
    fireball,
    footprint,
    tireTrackSand,
    waterRipple,
    hardwood,
    dinerTile,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
