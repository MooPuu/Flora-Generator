import * as THREE from 'three';
import { TextureResolution, TextureStyle } from './types';

export interface BotanicalTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, BotanicalTextureSet>();
const customTextureCache = new Map<string, THREE.Texture>();

/** Deterministic value noise for organic cellular detail */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Convert a grayscale height canvas into a true tangent-space normal map */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
    const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;

      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates procedural botanical PBR maps at the requested resolution (256..2048):
 * - Albedo detail map (multiplied by vertex colors)
 * - Tangent-space Normal map (Sobel-derived from vein heightfield)
 * - Roughness map (glossy waxy veins, matte organic margins)
 */
export function getBotanicalTextures(
  style: TextureStyle,
  resolution: TextureResolution = 1024
): BotanicalTextureSet {
  const key = `${style}:${resolution}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = resolution;
  const scale = size / 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base fills
  ctx.fillStyle = '#f4f7f2';
  ctx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#a6a6a6';
  rCtx.fillRect(0, 0, size, size);

  // Subtle chlorophyll micro-variation across surface
  const grainCount = Math.round(420 * Math.min(2, scale));
  for (let i = 0; i < grainCount; i++) {
    const x = hash2(i, 1.3) * size;
    const y = hash2(i, 7.9) * size;
    const rad = (6 + hash2(i, 3.7) * 22) * scale;
    const bright = hash2(i, 9.1) > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.032)' : 'rgba(20,42,18,0.028)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  let normalStrength = 2.4;

  if (style === 'ribbed') {
    normalStrength = 2.6;
    const across = ctx.createLinearGradient(0, 0, size, 0);
    across.addColorStop(0, 'rgba(18,36,15,0.12)');
    across.addColorStop(0.25, 'rgba(255,255,255,0.06)');
    across.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    across.addColorStop(0.75, 'rgba(255,255,255,0.06)');
    across.addColorStop(1, 'rgba(18,36,15,0.12)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, size, size);

    const ribCount = 36;
    for (let i = 0; i < ribCount; i++) {
      const x = (i / (ribCount - 1)) * size;
      const distMid = Math.abs(x - size / 2) / (size / 2);
      const isMajor = i % 3 === 0;
      const w = (isMajor ? 4.5 : 2.2) * scale;

      ctx.fillStyle = isMajor
        ? `rgba(255,255,255,${0.14 - distMid * 0.06})`
        : 'rgba(20,40,16,0.07)';
      ctx.fillRect(x - w / 2, 0, w, size);

      hCtx.fillStyle = isMajor ? '#b8b8b8' : '#686868';
      hCtx.fillRect(x - w / 2, 0, w, size);

      rCtx.fillStyle = isMajor ? '#888888' : '#bababa';
      rCtx.fillRect(x - w / 2, 0, w, size);
    }

    const midHalf = 14 * scale;
    const midGrad = hCtx.createLinearGradient(size / 2 - midHalf, 0, size / 2 + midHalf, 0);
    midGrad.addColorStop(0, 'rgba(128,128,128,0)');
    midGrad.addColorStop(0.5, 'rgba(245,245,245,0.95)');
    midGrad.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = midGrad;
    hCtx.fillRect(size / 2 - midHalf, 0, midHalf * 2, size);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(size / 2 - 4 * scale, 0, 8 * scale, size);
    rCtx.fillStyle = '#6c6c6c';
    rCtx.fillRect(size / 2 - 6 * scale, 0, 12 * scale, size);
  } else if (style === 'veined') {
    normalStrength = 3.0;
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, 'rgba(16,38,18,0.12)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.14)');
    grad.addColorStop(1, 'rgba(16,38,18,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const stepY = Math.max(1, Math.round(2 * scale));
    for (let y = 0; y < size; y += stepY) {
      const t = 1 - y / size;
      const ribW = 14 * scale * (1 - t * 0.72);
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(size / 2 - ribW * 0.35, y, ribW * 0.7, stepY + 1);
      hCtx.fillStyle = '#ececec';
      hCtx.fillRect(size / 2 - ribW * 0.5, y, ribW, stepY + 1);
      rCtx.fillStyle = '#646464';
      rCtx.fillRect(size / 2 - ribW * 0.5, y, ribW, stepY + 1);
    }

    const veinPairs = 11;
    for (let i = 1; i <= veinPairs; i++) {
      const frac = i / (veinPairs + 1);
      const startY = size * (1 - frac);
      const rise = (62 + (1 - frac) * 35) * scale;

      for (const dir of [-1, 1]) {
        const endX = size / 2 + dir * size * 0.49;
        const ctrlX = size / 2 + dir * size * 0.24;
        const ctrlY = startY - rise * 0.32;
        const endY = startY - rise;

        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 4.2 * scale * (1 - frac * 0.45);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(size / 2, startY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(15,35,16,0.08)';
        ctx.lineWidth = 2.0 * scale;
        ctx.beginPath();
        ctx.moveTo(size / 2, startY + 4 * scale);
        ctx.quadraticCurveTo(ctrlX, ctrlY + 4 * scale, endX, endY + 4 * scale);
        ctx.stroke();

        hCtx.strokeStyle = '#d4d4d4';
        hCtx.lineWidth = 5.5 * scale * (1 - frac * 0.4);
        hCtx.lineCap = 'round';
        hCtx.beginPath();
        hCtx.moveTo(size / 2, startY);
        hCtx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        hCtx.stroke();

        rCtx.strokeStyle = '#747474';
        rCtx.lineWidth = 5 * scale;
        rCtx.beginPath();
        rCtx.moveTo(size / 2, startY);
        rCtx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        rCtx.stroke();
      }
    }
  } else if (style === 'serrated') {
    normalStrength = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(size / 2, size);
    ctx.lineTo(size / 2, 0);
    ctx.stroke();

    hCtx.strokeStyle = '#e0e0e0';
    hCtx.lineWidth = 8 * scale;
    hCtx.beginPath();
    hCtx.moveTo(size / 2, size);
    hCtx.lineTo(size / 2, 0);
    hCtx.stroke();

    for (let i = 1; i <= 24; i++) {
      const y = size - (i / 25) * size;
      for (const dir of [-1, 1]) {
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2.2 * scale;
        ctx.beginPath();
        ctx.moveTo(size / 2, y);
        ctx.lineTo(size / 2 + dir * size * 0.49, y - 34 * scale);
        ctx.stroke();

        hCtx.strokeStyle = '#b4b4b4';
        hCtx.lineWidth = 3.2 * scale;
        hCtx.beginPath();
        hCtx.moveTo(size / 2, y);
        hCtx.lineTo(size / 2 + dir * size * 0.49, y - 34 * scale);
        hCtx.stroke();
      }
    }
  } else if (style === 'bark') {
    normalStrength = 3.8;
    // Deep furrowed organic tree bark ridges
    ctx.fillStyle = '#d8d0c8';
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#cfcfcf';
    rCtx.fillRect(0, 0, size, size);

    const furrows = 42;
    for (let i = 0; i < furrows; i++) {
      const baseX = (i / furrows) * size;
      const isDeep = i % 3 === 0;
      ctx.strokeStyle = isDeep ? 'rgba(28,18,12,0.42)' : 'rgba(255,248,238,0.22)';
      ctx.lineWidth = (isDeep ? 6.5 : 4.2) * scale;
      ctx.beginPath();
      hCtx.strokeStyle = isDeep ? '#343434' : '#d6d6d6';
      hCtx.lineWidth = (isDeep ? 8.5 : 5.5) * scale;
      hCtx.beginPath();

      for (let y = 0; y <= size; y += Math.max(8, Math.round(16 * scale))) {
        const wobble = Math.sin(y * 0.025 / scale + i * 1.9) * 9 * scale + (hash2(i, y * 0.05) - 0.5) * 6 * scale;
        if (y === 0) {
          ctx.moveTo(baseX + wobble, y);
          hCtx.moveTo(baseX + wobble, y);
        } else {
          ctx.lineTo(baseX + wobble, y);
          hCtx.lineTo(baseX + wobble, y);
        }
      }
      ctx.stroke();
      hCtx.stroke();
    }
  } else if (style === 'moss') {
    normalStrength = 3.2;
    // Velvety spongy moss carpet micro-clusters
    ctx.fillStyle = '#e8f0e4';
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(0, 0, size, size);

    const dots = Math.round(1200 * Math.min(2, scale));
    for (let i = 0; i < dots; i++) {
      const x = hash2(i, 2.1) * size;
      const y = hash2(i, 5.7) * size;
      const rad = (2.5 + hash2(i, 8.4) * 7.5) * scale;
      const bright = hash2(i, 1.7) > 0.45;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.22)' : 'rgba(18,38,16,0.2)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();

      hCtx.fillStyle = bright ? 'rgba(225,225,225,0.55)' : 'rgba(55,55,55,0.55)';
      hCtx.beginPath();
      hCtx.arc(x, y, rad, 0, Math.PI * 2);
      hCtx.fill();
    }
  } else {
    normalStrength = 1.4;
    const grad = ctx.createRadialGradient(
      size / 2,
      size * 0.42,
      24 * scale,
      size / 2,
      size / 2,
      size * 0.62
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.18)');
    grad.addColorStop(0.7, 'rgba(240,248,245,0.05)');
    grad.addColorStop(1, 'rgba(18,32,28,0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 180; i++) {
      const x = hash2(i, 4.1) * size;
      const y = hash2(i, 8.2) * size;
      hCtx.fillStyle = hash2(i, 2.7) > 0.5 ? 'rgba(145,145,145,0.3)' : 'rgba(112,112,112,0.3)';
      hCtx.beginPath();
      hCtx.arc(x, y, (8 + hash2(i, 6.3) * 14) * scale, 0, Math.PI * 2);
      hCtx.fill();
    }
    rCtx.fillStyle = '#929292';
    rCtx.fillRect(0, 0, size, size);
  }

  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, normalStrength);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.anisotropy = 8;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  const set: BotanicalTextureSet = { map, normalMap, roughnessMap };
  textureCache.set(key, set);
  return set;
}

/**
 * Loads and caches a user-supplied custom image texture (data URL)
 * with repeat wrapping and high anisotropy.
 */
export function getCustomTexture(
  dataUrl: string,
  isSRGB: boolean,
  repeatX: number,
  repeatY: number
): THREE.Texture {
  const cacheKey = `${isSRGB ? 'srgb' : 'lin'}:${dataUrl.slice(0, 64)}:${dataUrl.length}`;
  let tex = customTextureCache.get(cacheKey);
  if (!tex) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    tex = new THREE.Texture(img);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    img.onload = () => {
      tex!.needsUpdate = true;
    };
    img.src = dataUrl;
    customTextureCache.set(cacheKey, tex);
  }
  tex.repeat.set(repeatX, repeatY);
  return tex;
}
