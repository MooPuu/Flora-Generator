import * as THREE from 'three';
import { LodLevel, MeshStats, PlantParams } from './types';
import { getBotanicalTextures, getCustomTexture } from './textures';

/** Fast deterministic PRNG (Mulberry32) */
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class GeometryBuilder {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  windData: number[] = []; // [windWeight, phase]
  indices: number[] = [];

  addVertex(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    r: number,
    g: number,
    b: number,
    windWeight: number,
    windPhase: number
  ): number {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(0, 1, 0);
    this.uvs.push(u, v);
    this.colors.push(r, g, b);
    this.windData.push(windWeight, windPhase);
    return idx;
  }

  addTri(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  addQuad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d);
  }

  toBufferGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('aWind', new THREE.Float32BufferAttribute(this.windData, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
}

export interface WindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uWindSpeed: { value: number };
}

export interface GeneratedPlantResult {
  group: THREE.Group;
  stats: MeshStats;
  windUniforms: WindUniforms;
  dispose: () => void;
}

/** Sample a 2D root position according to patchShape & clumpTightness */
function sampleRootPosition(
  rng: () => number,
  shape: PlantParams['patchShape'],
  radius: number,
  tightness: number,
  index: number,
  total: number
): [number, number] {
  if (radius <= 0.001) return [0, 0];

  const power = 0.52 + tightness * 1.65;

  if (shape === 'square') {
    const u = rng() * 2 - 1;
    const v = rng() * 2 - 1;
    const rx = Math.sign(u) * Math.pow(Math.abs(u), 1 + tightness * 1.1) * radius;
    const rz = Math.sign(v) * Math.pow(Math.abs(v), 1 + tightness * 1.1) * radius;
    return [rx, rz];
  }

  if (shape === 'ring') {
    const angle = (index / Math.max(1, total)) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const band = radius * (0.62 + rng() * 0.38);
    return [Math.cos(angle) * band, Math.sin(angle) * band];
  }

  const angle = rng() * Math.PI * 2;
  const dist = Math.pow(rng(), shape === 'clump' ? power : 0.5) * radius;
  return [Math.cos(angle) * dist, Math.sin(angle) * dist];
}

/**
 * Smooth 3-stop botanical color interpolation with gentle per-blade HSL jitter
 * and natural chlorophyll root AO (never crushed to pure black).
 */
function sampleBotanicalColor(
  t: number,
  baseCol: THREE.Color,
  midCol: THREE.Color,
  tipCol: THREE.Color,
  hueJitter: number,
  satJitter: number,
  litJitter: number,
  aoStrength: number,
  out: THREE.Color
) {
  if (t < 0.48) {
    out.copy(baseCol).lerp(midCol, t / 0.48);
  } else {
    out.copy(midCol).lerp(tipCol, (t - 0.48) / 0.52);
  }
  out.offsetHSL(hueJitter, satJitter, litJitter);

  // Soft, realistic ambient occlusion near root crown (floor at 0.42 so roots stay rich green)
  const ao = 1 - aoStrength * 0.55 * Math.pow(1 - t, 2.4);
  out.multiplyScalar(Math.max(0.42, ao));
}

/**
 * Build a high-detail curved 3D blade or broadleaf strip.
 * Supports 3-vertex (grass/LOD) or 5-vertex (broadleaf/hero) cross-sections
 * with natural lateral S-curve, midrib V-fold, and smooth margin cupping.
 */
function appendBlade(
  builder: GeometryBuilder,
  origin: THREE.Vector3,
  yaw: number,
  tilt: number,
  length: number,
  baseWidth: number,
  taper: number,
  segments: number,
  droop: number,
  curl: number,
  twist: number,
  vFold: number,
  baseCol: THREE.Color,
  midCol: THREE.Color,
  tipCol: THREE.Color,
  hueJ: number,
  satJ: number,
  litJ: number,
  aoStrength: number,
  windPhase: number,
  options?: {
    widthProfile?: (t: number) => number;
    windScale?: number;
    widthCols?: 3 | 5;
    lateralBend?: number;
    edgeWave?: number;
  }
) {
  const widthProfile = options?.widthProfile;
  const windScale = options?.windScale ?? 1.0;
  const cols = options?.widthCols ?? 3;
  const lateralBend = options?.lateralBend ?? 0;
  const edgeWave = options?.edgeWave ?? 0;

  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const tmpCol = new THREE.Color();

  const forwardX = cosY;
  const forwardZ = sinY;
  const rightX = -sinY;
  const rightZ = cosY;

  const rowIndices: number[][] = [];
  let px = origin.x;
  let py = origin.y;
  let pz = origin.z;
  const segLen = length / segments;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;

    const pitch = tilt + droop * Math.pow(t, 1.42) + curl * Math.pow(t, 2.75);
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);

    if (i > 0) {
      const sideCurve = lateralBend * Math.sin(t * Math.PI * 0.9) * segLen;
      px += forwardX * sinP * segLen + rightX * sideCurve;
      py += cosP * segLen;
      pz += forwardZ * sinP * segLen + rightZ * sideCurve;
    }

    let wFactor: number;
    if (widthProfile) {
      wFactor = widthProfile(t);
    } else {
      wFactor = Math.pow(1 - t, 0.42 + taper * 0.82) * (0.94 + 0.14 * Math.sin(t * Math.PI));
    }
    const halfW = baseWidth * 0.5 * Math.max(0, wFactor);

    sampleBotanicalColor(t, baseCol, midCol, tipCol, hueJ, satJ, litJ, aoStrength, tmpCol);
    const windWeight = Math.pow(Math.max(0, py), 1.35) * windScale;

    if (i === segments && halfW < 0.005) {
      const tipIdx = builder.addVertex(
        px,
        py,
        pz,
        0.5,
        1.0,
        tmpCol.r,
        tmpCol.g,
        tmpCol.b,
        windWeight,
        windPhase
      );
      rowIndices.push([tipIdx]);
    } else {
      const twistAngle = twist * t;
      const cosT = Math.cos(twistAngle);
      const sinT = Math.sin(twistAngle);

      const normX = -forwardX * cosP;
      const normY = sinP;
      const normZ = -forwardZ * cosP;

      const latX = rightX * cosT + normX * sinT;
      const latY = normY * sinT;
      const latZ = rightZ * cosT + normZ * sinT;

      const foldN_X = -rightX * sinT + normX * cosT;
      const foldN_Y = normY * cosT;
      const foldN_Z = -rightZ * sinT + normZ * cosT;

      const creaseDepth = halfW * vFold * 0.44;
      const row: number[] = [];

      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1); // 0..1
        const s = u * 2 - 1;      // -1..1
        const absS = Math.abs(s);

        // Smooth cupped cross-section: subtle V-trough at center, gently arched margins
        let lift = (Math.pow(absS, 1.35) - 0.35) * creaseDepth;
        if (edgeWave > 0 && absS > 0.6) {
          lift += Math.sin(t * Math.PI * 5 + s * 1.5) * halfW * edgeWave * absS;
        }

        const midBoost = 1 + (1 - absS) * 0.05;
        row.push(
          builder.addVertex(
            px + latX * (halfW * s) + foldN_X * lift,
            py + latY * (halfW * s) + foldN_Y * lift,
            pz + latZ * (halfW * s) + foldN_Z * lift,
            u,
            t,
            Math.min(1, tmpCol.r * midBoost),
            Math.min(1, tmpCol.g * midBoost),
            Math.min(1, tmpCol.b * midBoost),
            windWeight,
            windPhase
          )
        );
      }
      rowIndices.push(row);
    }
  }

  for (let i = 0; i < rowIndices.length - 1; i++) {
    const r0 = rowIndices[i];
    const r1 = rowIndices[i + 1];
    if (r1.length === 1) {
      for (let c = 0; c < r0.length - 1; c++) {
        builder.addTri(r0[c], r0[c + 1], r1[0]);
      }
    } else if (r0.length === r1.length) {
      for (let c = 0; c < r0.length - 1; c++) {
        builder.addQuad(r0[c], r0[c + 1], r1[c + 1], r1[c]);
      }
    }
  }
}

/** Build a slender tapered 3D tube/stem along a list of 3D points */
function appendStemTube(
  builder: GeometryBuilder,
  points: THREE.Vector3[],
  baseRadius: number,
  tipRadius: number,
  radialSegs: number,
  color: THREE.Color,
  aoStrength: number,
  windPhase: number
) {
  const rings: number[][] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const binorm = new THREE.Vector3();

  for (let i = 0; i < points.length; i++) {
    const t = i / Math.max(1, points.length - 1);
    const p = points[i];
    if (i < points.length - 1) {
      tangent.subVectors(points[i + 1], p).normalize();
    } else if (i > 0) {
      tangent.subVectors(p, points[i - 1]).normalize();
    }

    if (Math.abs(tangent.dot(up)) > 0.96) {
      side.set(1, 0, 0).cross(tangent).normalize();
    } else {
      side.copy(up).cross(tangent).normalize();
    }
    binorm.copy(tangent).cross(side).normalize();

    const r = baseRadius + (tipRadius - baseRadius) * t;
    const ao = Math.max(0.48, 1 - aoStrength * 0.45 * Math.pow(1 - t, 2));
    const ww = Math.pow(Math.max(0, p.y), 1.35);

    const ring: number[] = [];
    for (let s = 0; s < radialSegs; s++) {
      const a = (s / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const vx = p.x + (side.x * ca + binorm.x * sa) * r;
      const vy = p.y + (side.y * ca + binorm.y * sa) * r;
      const vz = p.z + (side.z * ca + binorm.z * sa) * r;
      ring.push(
        builder.addVertex(vx, vy, vz, s / radialSegs, t, color.r * ao, color.g * ao, color.b * ao, ww, windPhase)
      );
    }
    rings.push(ring);
  }

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let s = 0; s < radialSegs; s++) {
      const sn = (s + 1) % radialSegs;
      builder.addQuad(r0[s], r0[sn], r1[sn], r1[s]);
    }
  }
}

/** Build a smooth 3D fleshy succulent leaf (6-point cross-section for rounded fleshy margins) */
function appendSucculentLeaf(
  builder: GeometryBuilder,
  origin: THREE.Vector3,
  yaw: number,
  tilt: number,
  length: number,
  width: number,
  thickness: number,
  segments: number,
  droop: number,
  curl: number,
  vFold: number,
  baseCol: THREE.Color,
  midCol: THREE.Color,
  tipCol: THREE.Color,
  hueJ: number,
  satJ: number,
  litJ: number,
  aoStrength: number,
  windPhase: number
) {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const fX = cosY;
  const fZ = sinY;
  const rX = -sinY;
  const rZ = cosY;
  const tmpCol = new THREE.Color();

  let px = origin.x;
  let py = origin.y;
  let pz = origin.z;
  const segLen = length / segments;

  const rings: number[][] = []; // 6-vertex rounded boat cross-section

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pitch = tilt + droop * Math.pow(t, 1.4) + curl * Math.pow(t, 2.5);
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);

    if (i > 0) {
      px += fX * sinP * segLen;
      py += cosP * segLen;
      pz += fZ * sinP * segLen;
    }

    const wProfile = Math.sin(Math.pow(t, 0.62) * Math.PI * 0.96) * (1 - t * 0.16) + (1 - t) * 0.34;
    const halfW = width * 0.5 * Math.max(0, wProfile * (1 - Math.pow(t, 3.8)));
    const halfT = thickness * 0.5 * (1 - t * 0.85);

    const nX = -fX * cosP;
    const nY = sinP;
    const nZ = -fZ * cosP;

    sampleBotanicalColor(t, baseCol, midCol, tipCol, hueJ, satJ, litJ, aoStrength, tmpCol);
    const ww = Math.pow(Math.max(0, py), 1.4) * 0.22;

    if (i === segments) {
      const tip = builder.addVertex(px, py, pz, 0.5, 1, tmpCol.r, tmpCol.g, tmpCol.b, ww, windPhase);
      rings.push([tip]);
    } else {
      const cup = halfW * vFold * 0.24;
      const ringPts: Array<[number, number, number, number]> = [
        [-1.0, cup, 0.0, 0.96],
        [-0.45, halfT * 0.22, 0.25, 1.04],
        [0.45, halfT * 0.22, 0.75, 1.04],
        [1.0, cup, 1.0, 0.96],
        [0.48, -halfT * 0.88, 0.75, 0.84],
        [-0.48, -halfT * 0.88, 0.25, 0.84],
      ];

      const ring: number[] = [];
      for (const [sx, nyOff, u, shade] of ringPts) {
        ring.push(
          builder.addVertex(
            px + rX * (halfW * sx) + nX * nyOff,
            py + nY * nyOff,
            pz + rZ * (halfW * sx) + nZ * nyOff,
            u,
            t,
            Math.min(1, tmpCol.r * shade),
            Math.min(1, tmpCol.g * shade),
            Math.min(1, tmpCol.b * shade),
            ww,
            windPhase
          )
        );
      }
      rings.push(ring);
    }
  }

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const n = r0.length;
    if (r1.length === 1) {
      for (let s = 0; s < n; s++) {
        builder.addTri(r0[s], r0[(s + 1) % n], r1[0]);
      }
    } else {
      for (let s = 0; s < n; s++) {
        const sn = (s + 1) % n;
        builder.addQuad(r0[s], r0[sn], r1[sn], r1[s]);
      }
    }
  }
}

/**
 * Build a sculpted, multi-layered 3D wildflower bloom with:
 * - Smooth curved stem & green sepal calyx cup
 * - Double ring of curved, cupped, rounded-tip 3D petals
 * - Multi-ring golden pollen dome center
 */
function appendFlower(
  flowerBuilder: GeometryBuilder,
  stemBuilder: GeometryBuilder,
  root: THREE.Vector3,
  yaw: number,
  tilt: number,
  height: number,
  size: number,
  petalColor: THREE.Color,
  centerColor: THREE.Color,
  stemColor: THREE.Color,
  aoStrength: number,
  windPhase: number,
  rng: () => number,
  lod: LodLevel,
  petalCountInput = 7
) {
  const segs = lod === 2 ? 4 : 6;
  const pts: THREE.Vector3[] = [];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  let x = root.x;
  let y = root.y;
  let z = root.z;
  const step = height / segs;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = tilt + 0.38 * Math.pow(t, 1.7);
    if (i > 0) {
      x += cosY * Math.sin(p) * step;
      y += Math.cos(p) * step;
      z += sinY * Math.sin(p) * step;
    }
    pts.push(new THREE.Vector3(x, y, z));
  }

  appendStemTube(stemBuilder, pts, 0.011, 0.0065, lod === 2 ? 4 : 5, stemColor, aoStrength, windPhase);

  const head = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const headUp = new THREE.Vector3().subVectors(head, prev).normalize();
  // Gently align head upward toward the sky with natural organic tilt
  headUp.lerp(new THREE.Vector3(0, 1, 0), 0.55).normalize();

  const refAxis = Math.abs(headUp.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const basisX = new THREE.Vector3().crossVectors(refAxis, headUp).normalize();
  const basisZ = new THREE.Vector3().crossVectors(headUp, basisX).normalize();

  const ww = Math.pow(Math.max(0, head.y), 1.35);

  const toWorld = (lx: number, ly: number, lz: number) =>
    new THREE.Vector3(
      head.x + basisX.x * lx + headUp.x * ly + basisZ.x * lz,
      head.y + basisX.y * lx + headUp.y * ly + basisZ.y * lz,
      head.z + basisX.z * lx + headUp.z * ly + basisZ.z * lz
    );

  // Small green calyx cup beneath petals
  const calyxR = size * 0.24;
  const calyxBase = toWorld(0, -size * 0.14, 0);
  const cbIdx = stemBuilder.addVertex(
    calyxBase.x,
    calyxBase.y,
    calyxBase.z,
    0.5,
    0,
    stemColor.r * 0.85,
    stemColor.g * 0.9,
    stemColor.b * 0.85,
    ww,
    windPhase
  );
  const calyxRing: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = toWorld(Math.cos(a) * calyxR, -size * 0.01, Math.sin(a) * calyxR);
    calyxRing.push(
      stemBuilder.addVertex(p.x, p.y, p.z, i / 6, 1, stemColor.r, stemColor.g * 1.1, stemColor.b, ww, windPhase)
    );
  }
  for (let i = 0; i < 6; i++) {
    stemBuilder.addTri(cbIdx, calyxRing[i], calyxRing[(i + 1) % 6]);
  }

  // Sculpted double-layer petals
  const basePetalCol = petalColor
    .clone()
    .offsetHSL((rng() - 0.5) * 0.035, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.06);
  const throatCol = basePetalCol.clone().lerp(centerColor, 0.35).multiplyScalar(0.88);
  const tipPetalCol = basePetalCol.clone().lerp(new THREE.Color(0xffffff), 0.16);
  const tmpC = new THREE.Color();

  const pCount = Math.max(4, Math.min(12, Math.round(petalCountInput)));
  const layers = lod === 2
    ? [{ count: Math.min(6, pCount), scale: 1.0, lift: 0.22, offset: 0 }]
    : [
        { count: pCount, scale: 1.0, lift: 0.16, offset: 0 },
        { count: pCount, scale: 0.78, lift: 0.34, offset: Math.PI / pCount },
      ];

  const pSegs = lod === 2 ? 2 : 4;

  for (const layer of layers) {
    for (let p = 0; p < layer.count; p++) {
      const a = (p / layer.count) * Math.PI * 2 + yaw + layer.offset + (rng() - 0.5) * 0.08;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const pLen = size * layer.scale * (0.92 + rng() * 0.16);
      const pMaxW = pLen * 0.36;

      const rows: number[][] = [];
      for (let s = 0; s <= pSegs; s++) {
        const t = s / pSegs;
        // Organic teardrop/obovate petal contour with rounded tip
        const w = pMaxW * Math.sin(Math.pow(t, 0.62) * Math.PI) * (0.45 + 0.55 * Math.sin(t * Math.PI * 0.85));
        const rDist = size * 0.12 + t * pLen;
        // Natural upward cup then gentle outward arch at tip
        const archY = Math.sin(t * Math.PI * 0.82) * pLen * layer.lift - Math.pow(t, 3) * pLen * 0.08;
        const cupEdge = w * 0.24;

        if (t < 0.35) {
          tmpC.copy(throatCol).lerp(basePetalCol, t / 0.35);
        } else {
          tmpC.copy(basePetalCol).lerp(tipPetalCol, (t - 0.35) / 0.65);
        }

        if (s === pSegs) {
          const tipPos = toWorld(ca * rDist, archY, sa * rDist);
          rows.push([
            flowerBuilder.addVertex(
              tipPos.x,
              tipPos.y,
              tipPos.z,
              0.5,
              1,
              tmpC.r,
              tmpC.g,
              tmpC.b,
              ww,
              windPhase
            ),
          ]);
        } else {
          const leftPos = toWorld(ca * rDist - sa * w, archY + cupEdge, sa * rDist + ca * w);
          const midPos = toWorld(ca * rDist, archY - cupEdge * 0.2, sa * rDist);
          const rightPos = toWorld(ca * rDist + sa * w, archY + cupEdge, sa * rDist - ca * w);

          rows.push([
            flowerBuilder.addVertex(leftPos.x, leftPos.y, leftPos.z, 0, t, tmpC.r, tmpC.g, tmpC.b, ww, windPhase),
            flowerBuilder.addVertex(
              midPos.x,
              midPos.y,
              midPos.z,
              0.5,
              t,
              tmpC.r * 0.96,
              tmpC.g * 0.96,
              tmpC.b * 0.96,
              ww,
              windPhase
            ),
            flowerBuilder.addVertex(rightPos.x, rightPos.y, rightPos.z, 1, t, tmpC.r, tmpC.g, tmpC.b, ww, windPhase),
          ]);
        }
      }

      for (let s = 0; s < rows.length - 1; s++) {
        const r0 = rows[s];
        const r1 = rows[s + 1];
        if (r1.length === 1) {
          flowerBuilder.addTri(r0[0], r0[1], r1[0]);
          flowerBuilder.addTri(r0[1], r0[2], r1[0]);
        } else {
          flowerBuilder.addQuad(r0[0], r0[1], r1[1], r1[0]);
          flowerBuilder.addQuad(r0[1], r0[2], r1[2], r1[1]);
        }
      }
    }
  }

  // Smooth multi-ring domed pollen center
  const cR = size * 0.22;
  const domeRings = 2;
  const domeSlices = lod === 2 ? 6 : 10;
  const domeRows: number[][] = [];
  for (let r = 0; r < domeRings; r++) {
    const phi = (r / domeRings) * (Math.PI * 0.42);
    const rad = cR * Math.cos(phi);
    const hy = size * 0.02 + cR * 0.65 * Math.sin(phi);
    const shade = 0.82 + (r / domeRings) * 0.24;
    const row: number[] = [];
    for (let i = 0; i < domeSlices; i++) {
      const a = (i / domeSlices) * Math.PI * 2;
      const p = toWorld(Math.cos(a) * rad, hy, Math.sin(a) * rad);
      row.push(
        flowerBuilder.addVertex(
          p.x,
          p.y,
          p.z,
          0.5,
          0.5,
          Math.min(1, centerColor.r * shade),
          Math.min(1, centerColor.g * shade),
          Math.min(1, centerColor.b * shade),
          ww,
          windPhase
        )
      );
    }
    domeRows.push(row);
  }
  const apexPos = toWorld(0, size * 0.02 + cR * 0.72, 0);
  const apexIdx = flowerBuilder.addVertex(
    apexPos.x,
    apexPos.y,
    apexPos.z,
    0.5,
    0.5,
    Math.min(1, centerColor.r * 1.12),
    Math.min(1, centerColor.g * 1.12),
    Math.min(1, centerColor.b * 1.05),
    ww,
    windPhase
  );
  for (let i = 0; i < domeSlices; i++) {
    const inext = (i + 1) % domeSlices;
    flowerBuilder.addQuad(domeRows[0][i], domeRows[0][inext], domeRows[1][inext], domeRows[1][i]);
    flowerBuilder.addTri(domeRows[1][i], domeRows[1][inext], apexIdx);
  }
}

/**
 * Attach smooth vertex-shader wind animation AND subtle botanical subsurface
 * scattering (warm translucent backlit glow) to MeshStandardMaterial.
 */
function applyBotanicalShader(
  material: THREE.MeshStandardMaterial,
  windUniforms: WindUniforms,
  sssStrength = 0.28
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.uniforms.uWindSpeed = windUniforms.uWindSpeed;
    shader.uniforms.uSssStrength = { value: sssStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec2 aWind;
         uniform float uTime;
         uniform float uWindStrength;
         uniform float uWindSpeed;
         varying float vHeightMask;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vHeightMask = clamp(position.y * 0.85, 0.0, 1.0);
         float wWeight = aWind.x;
         float wPhase = aWind.y;
         float t = uTime * uWindSpeed;
         float gust = sin(t * 1.35 + wPhase + position.x * 1.7 + position.z * 1.3) * 0.65
                    + sin(t * 2.8 + wPhase * 2.1) * 0.35;
         float sway = gust * uWindStrength * 0.14 * wWeight;
         transformed.x += sway;
         transformed.z += sway * 0.45 + cos(t * 1.9 + wPhase) * uWindStrength * 0.04 * wWeight;
         transformed.y -= abs(sway) * 0.16;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uSssStrength;
         varying float vHeightMask;`
      )
      .replace(
        '#include <dithering_fragment>',
        `// Subtle warm foliage translucency / subsurface glow toward blade tips
         vec3 viewDir = normalize(vViewPosition);
         float rimGlow = pow(1.0 - abs(dot(normal, viewDir)), 2.2);
         vec3 sssTint = diffuseColor.rgb * vec3(1.18, 1.28, 0.72);
         gl_FragColor.rgb += sssTint * (0.09 + rimGlow * 0.22) * uSssStrength * (0.35 + 0.65 * vHeightMask);
         #include <dithering_fragment>`
      );
  };
  material.customProgramCacheKey = () => `flora-generator-sss-${sssStrength}`;
}

export function generatePlant(params: PlantParams, lod: LodLevel = 0): GeneratedPlantResult {
  const t0 = performance.now();
  const rng = createRng(params.seed);

  const countScale = lod === 0 ? 1 : lod === 1 ? 0.56 : 0.28;
  const segScale = lod === 0 ? 1 : lod === 1 ? 0.72 : 0.5;

  const count = Math.max(3, Math.round(params.count * countScale));
  const segments = Math.max(3, Math.round(params.segments * segScale));

  const foliageBuilder = new GeometryBuilder();
  const stemBuilder = new GeometryBuilder();
  const flowerBuilder = new GeometryBuilder();

  const baseCol = new THREE.Color(params.baseColor);
  const midCol = new THREE.Color(params.midColor);
  const tipCol = new THREE.Color(params.tipColor);
  const dryCol = new THREE.Color(params.dryColor);
  const dryBaseCol = baseCol.clone().lerp(dryCol, 0.45);
  const dryMidCol = dryCol.clone().multiplyScalar(0.92);
  const dryTipCol = dryCol.clone().lerp(new THREE.Color(0xfef3c7), 0.25);
  const stemCol = new THREE.Color(params.stemColor);
  const flowerCol = new THREE.Color(params.flowerColor);
  const flowerCenterCol = new THREE.Color(params.flowerCenterColor);

  // Growth stage organically scales height, width, and droop
  const gScale = Math.max(0.2, params.growthStage);
  const effHeight = params.height * gScale;
  const effWidth = params.width * (0.62 + 0.38 * gScale);
  const effDroop = params.droop * (0.45 + 0.55 * gScale);

  const origin = new THREE.Vector3();

  if (params.archetype === 'grass') {
    // Organic sub-tuft centers so grass forms natural botanical bunches instead of flat scatter
    const tuftCount = Math.max(3, Math.min(18, Math.round(count / 14)));
    const tufts: Array<[number, number]> = [];
    for (let t = 0; t < tuftCount; t++) {
      tufts.push(
        sampleRootPosition(rng, params.patchShape, params.spreadRadius * 0.85, params.clumpTightness, t, tuftCount)
      );
    }

    for (let i = 0; i < count; i++) {
      let rx: number;
      let rz: number;
      if (params.patchShape === 'clump' || params.patchShape === 'circle') {
        const [tx, tz] = tufts[i % tuftCount];
        const localA = rng() * Math.PI * 2;
        const localR = Math.pow(rng(), 0.7) * Math.max(0.05, params.spreadRadius * 0.26);
        rx = tx + Math.cos(localA) * localR;
        rz = tz + Math.sin(localA) * localR;
      } else {
        [rx, rz] = sampleRootPosition(
          rng,
          params.patchShape,
          params.spreadRadius,
          params.clumpTightness,
          i,
          count
        );
      }
      origin.set(rx, 0, rz);

      const radialAngle = Math.atan2(rz, rx);
      const yaw =
        params.patchShape === 'clump' && rx * rx + rz * rz > 0.0004
          ? radialAngle + (rng() - 0.5) * 1.55
          : rng() * Math.PI * 2;

      const distRatio = params.spreadRadius > 0 ? Math.min(1, Math.hypot(rx, rz) / params.spreadRadius) : 0;
      // Mix of shorter understory shoots (30%) and full hero blades (70%)
      const understory = i % 3 === 0 ? 0.62 + rng() * 0.25 : 1.0;
      const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
      const height = Math.max(0.12, effHeight * hVar * understory * (1 - distRatio * 0.16));
      const tilt = (0.08 + distRatio * 0.52 + rng() * 0.36) * params.tiltSpread;
      const bladeW = effWidth * (0.76 + rng() * 0.48);

      const hueJ = (rng() - 0.5) * params.colorVariation * 0.32;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.45;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.36;
      const isDry = rng() < params.dryRatio;

      appendBlade(
        foliageBuilder,
        origin,
        yaw,
        tilt,
        height,
        bladeW,
        params.taper,
        segments,
        effDroop * (0.74 + rng() * 0.52),
        params.curl * (0.7 + rng() * 0.6),
        params.twist * (rng() - 0.5) * 2,
        params.vFold,
        isDry ? dryBaseCol : baseCol,
        isDry ? dryMidCol : midCol,
        isDry ? dryTipCol : tipCol,
        hueJ,
        satJ,
        litJ,
        params.aoStrength,
        rng() * Math.PI * 2,
        {
          widthCols: lod === 0 && bladeW > 0.055 ? 5 : 3,
          lateralBend: (rng() - 0.5) * 0.3,
        }
      );
    }
  } else if (params.archetype === 'fern') {
    const leafletSegs = Math.max(2, Math.round(segments * 0.5));
    const pairs = Math.max(3, Math.round(params.leafPairs * (lod === 2 ? 0.65 : 1)));

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius,
        params.clumpTightness,
        i,
        count
      );
      const yaw = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.42;
      const layerFrac = i / Math.max(1, count - 1);
      const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
      const frondLen = Math.max(0.25, effHeight * hVar * (0.76 + layerFrac * 0.34));
      const tilt = (0.16 + layerFrac * 0.72) * params.tiltSpread;
      const droop = effDroop * (0.82 + rng() * 0.36);
      const windPhase = rng() * Math.PI * 2;
      const isDry = rng() < params.dryRatio;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const spinePts: THREE.Vector3[] = [];
      let sx = rx;
      let sy = 0;
      let sz = rz;
      const step = frondLen / segments;
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const p = tilt + droop * Math.pow(t, 1.4) + params.curl * Math.pow(t, 2.6);
        if (s > 0) {
          sx += cosY * Math.sin(p) * step;
          sy += Math.cos(p) * step;
          sz += sinY * Math.sin(p) * step;
        }
        spinePts.push(new THREE.Vector3(sx, sy, sz));
      }

      appendStemTube(
        stemBuilder,
        spinePts,
        Math.max(0.008, params.width * 0.42),
        0.0028,
        lod === 2 ? 4 : 5,
        stemCol,
        params.aoStrength,
        windPhase
      );

      const hueJ = (rng() - 0.5) * params.colorVariation * 0.28;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.4;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.32;

      for (let p = 0; p < pairs; p++) {
        const frac = params.stemHeight + ((p + 0.5) / pairs) * (1 - params.stemHeight);
        const fIdx = Math.min(segments - 1, Math.floor(frac * segments));
        const subT = frac * segments - fIdx;
        const attach = new THREE.Vector3().lerpVectors(spinePts[fIdx], spinePts[fIdx + 1], subT);

        const envelope = Math.sin(Math.pow((p + 0.55) / (pairs + 0.55), 0.72) * Math.PI);
        const leafletLen = frondLen * 0.25 * params.leafSize * (0.32 + envelope * 0.88);
        const leafletW = leafletLen * 0.35;

        for (const side of [-1, 1]) {
          const pinnaYaw = yaw + side * (Math.PI * 0.42 - frac * 0.22) + (rng() - 0.5) * 0.12;
          const pinnaTilt = Math.PI * 0.34 + frac * 0.22 + (rng() - 0.5) * 0.12;

          appendBlade(
            foliageBuilder,
            attach,
            pinnaYaw,
            pinnaTilt,
            leafletLen,
            leafletW,
            params.taper,
            leafletSegs,
            0.34 + droop * 0.2,
            0.14,
            params.twist * side * 0.32,
            params.vFold,
            isDry ? dryBaseCol : baseCol,
            isDry ? dryMidCol : midCol,
            isDry ? dryTipCol : tipCol,
            hueJ,
            satJ,
            litJ,
            params.aoStrength * (1 - frac * 0.6),
            windPhase,
            {
              widthProfile: (lt) => Math.sin(Math.pow(lt, 0.68) * Math.PI) * (1 - lt * 0.12),
              widthCols: 3,
              lateralBend: side * 0.12,
            }
          );
        }
      }
      // Terminal apical leaflet at the very tip of the frond for a natural tapered finish
      const frondTip = spinePts[spinePts.length - 1];
      appendBlade(
        foliageBuilder,
        frondTip,
        yaw,
        tilt + droop + params.curl * 0.6,
        frondLen * 0.14 * params.leafSize,
        frondLen * 0.055 * params.leafSize,
        0.92,
        Math.max(2, leafletSegs),
        0.35,
        0.15,
        0,
        params.vFold,
        isDry ? dryMidCol : midCol,
        isDry ? dryTipCol : tipCol,
        isDry ? dryTipCol : tipCol,
        hueJ,
        satJ,
        litJ,
        0,
        windPhase,
        {
          widthProfile: (lt) => Math.sin(Math.pow(lt, 0.65) * Math.PI),
          widthCols: 3,
        }
      );
    }
  } else if (params.archetype === 'broadleaf') {
    const leafCols: 3 | 5 = lod === 0 ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius,
        params.clumpTightness,
        i,
        count
      );
      const goldenAngle = 2.39996323;
      const yaw = i * goldenAngle + (rng() - 0.5) * 0.32;
      const layerFrac = i / Math.max(1, count - 1);
      const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
      const totalH = Math.max(0.25, effHeight * hVar * (0.72 + layerFrac * 0.35));
      const petioleLen = totalH * Math.max(0.12, params.stemHeight);
      const bladeLen = totalH * (1 - params.stemHeight * 0.52) * params.leafSize * 0.68;
      const bladeW = effWidth * params.leafSize * (0.82 + rng() * 0.32);
      const isDry = rng() < params.dryRatio;

      const tilt = (0.12 + layerFrac * 0.62) * params.tiltSpread;
      const windPhase = rng() * Math.PI * 2;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const stemSegs = 5;
      const stemPts: THREE.Vector3[] = [];
      let sx = rx;
      let sy = 0;
      let sz = rz;
      const sStep = petioleLen / stemSegs;
      for (let s = 0; s <= stemSegs; s++) {
        const t = s / stemSegs;
        const p = tilt + 0.35 * t * t;
        if (s > 0) {
          sx += cosY * Math.sin(p) * sStep;
          sy += Math.cos(p) * sStep;
          sz += sinY * Math.sin(p) * sStep;
        }
        stemPts.push(new THREE.Vector3(sx, sy, sz));
      }

      appendStemTube(stemBuilder, stemPts, 0.019, 0.011, lod === 2 ? 4 : 6, stemCol, params.aoStrength, windPhase);

      const leafOrigin = stemPts[stemPts.length - 1];
      const hueJ = (rng() - 0.5) * params.colorVariation * 0.28;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.38;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.32;

      appendBlade(
        foliageBuilder,
        leafOrigin,
        yaw + (rng() - 0.5) * 0.16,
        tilt + 0.42,
        bladeLen,
        bladeW,
        params.taper,
        segments,
        effDroop * (0.78 + rng() * 0.34),
        params.curl,
        params.twist * (rng() - 0.5) * 1.3,
        params.vFold,
        isDry ? dryBaseCol : baseCol,
        isDry ? dryMidCol : midCol,
        isDry ? dryTipCol : tipCol,
        hueJ,
        satJ,
        litJ,
        params.aoStrength * 0.5,
        windPhase,
        {
          // Cordate (heart-lobed) base tapering to an acuminate tropical drip-tip
          widthProfile: (t) =>
            Math.sin(Math.pow(t, 0.52) * Math.PI) * (1.02 + 0.28 * Math.sin(t * Math.PI * 0.8) * (1 - t)),
          widthCols: leafCols,
          edgeWave: 0.085,
        }
      );
    }
  } else if (params.archetype === 'succulent') {
    const goldenAngle = 2.39996323;
    for (let i = 0; i < count; i++) {
      const frac = i / Math.max(1, count - 1);
      const yaw = i * goldenAngle + (rng() - 0.5) * 0.05;
      const rOff = frac * params.spreadRadius * 0.7;
      origin.set(Math.cos(yaw) * rOff, (1 - frac) * 0.08, Math.sin(yaw) * rOff);

      const leafLen =
        effHeight *
        (0.34 + frac * 0.74) *
        (1 - params.heightVariance * 0.3 + rng() * params.heightVariance * 0.6);
      const leafW = effWidth * (0.62 + frac * 0.55);
      const leafThick = leafW * 0.28;
      const tilt = (0.08 + Math.pow(frac, 0.85) * 1.15) * params.tiltSpread;

      const hueJ = (rng() - 0.5) * params.colorVariation * 0.24;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.28;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.22;

      appendSucculentLeaf(
        foliageBuilder,
        origin,
        yaw,
        tilt,
        leafLen,
        leafW,
        leafThick,
        segments,
        params.droop * (0.4 + frac * 0.75),
        params.curl,
        params.vFold,
        baseCol,
        midCol,
        tipCol,
        hueJ,
        satJ,
        litJ,
        params.aoStrength,
        rng() * Math.PI * 2
      );
    }
  } else if (params.archetype === 'bush') {
    // Branching woody shrub: primary curved trunks -> secondary forks -> dense 3D leaf rosettes
    const leafSegs = Math.max(2, Math.round(segments * 0.5));
    const leavesPerTwig = Math.max(3, Math.round(params.leafPairs * (lod === 2 ? 0.6 : 1)));

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius * 0.72,
        params.clumpTightness,
        i,
        count
      );
      const yaw = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.65;
      const layerFrac = i / Math.max(1, count - 1);
      const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
      const branchLen = Math.max(0.28, effHeight * hVar * (0.65 + layerFrac * 0.42));
      const tilt = (0.14 + layerFrac * 0.68) * params.tiltSpread;
      const windPhase = rng() * Math.PI * 2;
      const isDry = rng() < params.dryRatio;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      // Primary woody branch
      const bSegs = 5;
      const mainPts: THREE.Vector3[] = [];
      let bx = rx;
      let by = 0;
      let bz = rz;
      const bStep = branchLen / bSegs;
      for (let s = 0; s <= bSegs; s++) {
        const t = s / bSegs;
        const p = tilt + effDroop * 0.48 * t * t;
        if (s > 0) {
          bx += cosY * Math.sin(p) * bStep + (rng() - 0.5) * 0.025;
          by += Math.cos(p) * bStep;
          bz += sinY * Math.sin(p) * bStep + (rng() - 0.5) * 0.025;
        }
        mainPts.push(new THREE.Vector3(bx, by, bz));
      }
      appendStemTube(
        stemBuilder,
        mainPts,
        Math.max(0.012, effWidth * 0.35),
        0.005,
        lod === 2 ? 4 : 5,
        stemCol,
        params.aoStrength,
        windPhase
      );

      // Secondary sub-twigs branching off upper half
      const twigCount = lod === 2 ? 2 : 3;
      const twigs: THREE.Vector3[][] = [mainPts];
      for (let tw = 0; tw < twigCount; tw++) {
        const attachIdx = Math.min(bSegs - 1, Math.max(1, Math.floor(bSegs * (0.42 + tw * 0.2))));
        const startPt = mainPts[attachIdx];
        const twYaw = yaw + (tw % 2 === 0 ? 1 : -1) * (0.55 + rng() * 0.45);
        const twLen = branchLen * (0.34 + rng() * 0.22);
        const twPts: THREE.Vector3[] = [startPt.clone()];
        let tx = startPt.x;
        let ty = startPt.y;
        let tz = startPt.z;
        for (let s = 1; s <= 3; s++) {
          const st = s / 3;
          const tp = tilt + 0.35 + effDroop * 0.3 * st;
          tx += Math.cos(twYaw) * Math.sin(tp) * (twLen / 3);
          ty += Math.cos(tp) * (twLen / 3);
          tz += Math.sin(twYaw) * Math.sin(tp) * (twLen / 3);
          twPts.push(new THREE.Vector3(tx, ty, tz));
        }
        appendStemTube(stemBuilder, twPts, 0.008, 0.0035, 4, stemCol, params.aoStrength * 0.7, windPhase);
        twigs.push(twPts);
      }

      // Clothe each twig with sculpted 3D ovate leaves
      const hueJ = (rng() - 0.5) * params.colorVariation * 0.35;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.42;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.36;

      for (const twPts of twigs) {
        for (let l = 0; l < leavesPerTwig; l++) {
          const frac = 0.32 + (l / Math.max(1, leavesPerTwig - 1)) * 0.68;
          const idxF = frac * (twPts.length - 1);
          const i0 = Math.min(twPts.length - 2, Math.floor(idxF));
          const subT = idxF - i0;
          const attach = new THREE.Vector3().lerpVectors(twPts[i0], twPts[i0 + 1], subT);

          const lYaw = yaw + l * 2.39996 + (rng() - 0.5) * 0.45;
          const lTilt = 0.42 + rng() * 0.68;
          const lLen = 0.16 * params.leafSize * (0.75 + rng() * 0.5);
          const lW = lLen * 0.58;

          appendBlade(
            foliageBuilder,
            attach,
            lYaw,
            lTilt,
            lLen,
            lW,
            0.7,
            leafSegs,
            0.35 + effDroop * 0.15,
            0.18,
            (rng() - 0.5) * 0.5,
            params.vFold,
            isDry ? dryBaseCol : baseCol,
            isDry ? dryMidCol : midCol,
            isDry ? dryTipCol : tipCol,
            hueJ,
            satJ,
            litJ,
            params.aoStrength * (1 - frac * 0.5),
            windPhase,
            {
              widthProfile: (t) => Math.sin(Math.pow(t, 0.64) * Math.PI),
              widthCols: 3,
            }
          );
        }
      }
    }
  } else if (params.archetype === 'reed') {
    // Tall segmented reeds / cattails / pampas plumes with basal blades & cylindrical fuzzy seed spikes
    const plumeCol = new THREE.Color(params.flowerColor);
    const plumeTipCol = new THREE.Color(params.flowerCenterColor);

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius,
        params.clumpTightness,
        i,
        count
      );
      const yaw = rng() * Math.PI * 2;
      const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
      const reedH = Math.max(0.35, effHeight * hVar);
      const tilt = (0.04 + rng() * 0.24) * params.tiltSpread;
      const windPhase = rng() * Math.PI * 2;
      const isDry = rng() < params.dryRatio;

      // 65% long arching basal reed leaves, 35% tall flowering stalks with plumes/cattails
      const isStalk = i % 3 === 0;
      if (!isStalk) {
        const hueJ = (rng() - 0.5) * params.colorVariation * 0.3;
        const satJ = (rng() - 0.5) * params.colorVariation * 0.4;
        const litJ = (rng() - 0.5) * params.colorVariation * 0.34;
        appendBlade(
          foliageBuilder,
          new THREE.Vector3(rx, 0, rz),
          yaw,
          tilt * 1.45 + 0.08,
          reedH * (0.72 + rng() * 0.25),
          effWidth * (0.85 + rng() * 0.35),
          params.taper,
          segments,
          effDroop * (0.85 + rng() * 0.4),
          params.curl,
          params.twist * (rng() - 0.5) * 1.5,
          params.vFold,
          isDry ? dryBaseCol : baseCol,
          isDry ? dryMidCol : midCol,
          isDry ? dryTipCol : tipCol,
          hueJ,
          satJ,
          litJ,
          params.aoStrength,
          windPhase,
          { widthCols: 3, lateralBend: (rng() - 0.5) * 0.2 }
        );
      } else {
        const sSegs = Math.max(5, segments);
        const pts: THREE.Vector3[] = [];
        let sx = rx;
        let sy = 0;
        let sz = rz;
        const step = reedH / sSegs;
        for (let s = 0; s <= sSegs; s++) {
          const t = s / sSegs;
          const p = tilt + effDroop * 0.36 * Math.pow(t, 1.8);
          if (s > 0) {
            sx += Math.cos(yaw) * Math.sin(p) * step;
            sy += Math.cos(p) * step;
            sz += Math.sin(yaw) * Math.sin(p) * step;
          }
          pts.push(new THREE.Vector3(sx, sy, sz));
        }

        appendStemTube(
          stemBuilder,
          pts,
          Math.max(0.012, effWidth * 0.32),
          0.0055,
          lod === 2 ? 4 : 6,
          stemCol,
          params.aoStrength,
          windPhase
        );

        // 3D cylindrical/tapered cattail spike or pampas seed plume along top 25% of stalk
        const plumeStartIdx = Math.max(1, Math.floor(sSegs * 0.72));
        const plumePts = pts.slice(plumeStartIdx);
        const plumeR = Math.max(0.024, params.flowerSize * 0.26);
        const plumeSegs = lod === 2 ? 5 : 7;

        // Build plump sculpted seed head along plumePts
        const up = new THREE.Vector3(0, 1, 0);
        const tan = new THREE.Vector3();
        const sideV = new THREE.Vector3();
        const binV = new THREE.Vector3();
        const pRings: number[][] = [];
        const tmpC = new THREE.Color();

        for (let k = 0; k < plumePts.length; k++) {
          const kt = k / Math.max(1, plumePts.length - 1);
          const pt = plumePts[k];
          if (k < plumePts.length - 1) tan.subVectors(plumePts[k + 1], pt).normalize();
          else if (k > 0) tan.subVectors(pt, plumePts[k - 1]).normalize();

          if (Math.abs(tan.dot(up)) > 0.95) sideV.set(1, 0, 0).cross(tan).normalize();
          else sideV.copy(up).cross(tan).normalize();
          binV.copy(tan).cross(sideV).normalize();

          // Plump cigar/plume silhouette
          const profile = Math.sin(Math.pow(kt, 0.75) * Math.PI) * 0.92 + 0.14;
          const rad = plumeR * profile;
          const ww = Math.pow(Math.max(0, pt.y), 1.35);
          tmpC.copy(plumeCol).lerp(plumeTipCol, kt * 0.7);

          const ring: number[] = [];
          for (let s = 0; s < plumeSegs; s++) {
            const a = (s / plumeSegs) * Math.PI * 2;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            ring.push(
              flowerBuilder.addVertex(
                pt.x + (sideV.x * ca + binV.x * sa) * rad,
                pt.y + (sideV.y * ca + binV.y * sa) * rad,
                pt.z + (sideV.z * ca + binV.z * sa) * rad,
                s / plumeSegs,
                kt,
                tmpC.r,
                tmpC.g,
                tmpC.b,
                ww,
                windPhase
              )
            );
          }
          pRings.push(ring);
        }
        for (let k = 0; k < pRings.length - 1; k++) {
          for (let s = 0; s < plumeSegs; s++) {
            const sn = (s + 1) % plumeSegs;
            flowerBuilder.addQuad(pRings[k][s], pRings[k][sn], pRings[k + 1][sn], pRings[k + 1][s]);
          }
        }
      }
    }
  } else if (params.archetype === 'vine') {
    // Winding / arching trailing vine stems clothed in alternating sculpted leaves
    const leafSegs = Math.max(2, Math.round(segments * 0.45));
    const leavesPerVine = Math.max(4, Math.round(params.leafPairs * 1.4 * (lod === 2 ? 0.6 : 1)));

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius * 0.65,
        params.clumpTightness,
        i,
        count
      );
      const yaw = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
      const vineLen = Math.max(0.4, effHeight * hVar);
      const windPhase = rng() * Math.PI * 2;
      const isDry = rng() < params.dryRatio;

      const vSegs = Math.max(6, segments + 2);
      const vinePts: THREE.Vector3[] = [];
      let vx = rx;
      let vy = 0;
      let vz = rz;
      const step = vineLen / vSegs;
      const spiralDir = i % 2 === 0 ? 1 : -1;

      for (let s = 0; s <= vSegs; s++) {
        const t = s / vSegs;
        const curYaw = yaw + spiralDir * params.twist * 1.6 * t;
        const pitch = (0.18 + params.tiltSpread * 0.45) + effDroop * Math.pow(t, 1.35) + params.curl * Math.pow(t, 2.5);
        if (s > 0) {
          vx += Math.cos(curYaw) * Math.sin(pitch) * step;
          vy += Math.cos(pitch) * step;
          vz += Math.sin(curYaw) * Math.sin(pitch) * step;
        }
        vinePts.push(new THREE.Vector3(vx, Math.max(0.01, vy), vz));
      }

      appendStemTube(
        stemBuilder,
        vinePts,
        Math.max(0.01, effWidth * 0.25),
        0.004,
        lod === 2 ? 4 : 5,
        stemCol,
        params.aoStrength,
        windPhase
      );

      const hueJ = (rng() - 0.5) * params.colorVariation * 0.3;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.4;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.32;

      for (let l = 0; l < leavesPerVine; l++) {
        const frac = 0.14 + (l / Math.max(1, leavesPerVine - 1)) * 0.84;
        const fIdx = frac * (vinePts.length - 1);
        const i0 = Math.min(vinePts.length - 2, Math.floor(fIdx));
        const attach = new THREE.Vector3().lerpVectors(vinePts[i0], vinePts[i0 + 1], fIdx - i0);

        const side = l % 2 === 0 ? 1 : -1;
        const lYaw = yaw + spiralDir * params.twist * 1.6 * frac + side * 1.15 + (rng() - 0.5) * 0.35;
        const lTilt = 0.65 + rng() * 0.55;
        const sizeEnv = 0.65 + 0.45 * Math.sin(frac * Math.PI);
        const lLen = 0.19 * params.leafSize * sizeEnv;
        const lW = lLen * 0.78;

        appendBlade(
          foliageBuilder,
          attach,
          lYaw,
          lTilt,
          lLen,
          lW,
          0.62,
          leafSegs,
          0.42,
          0.22,
          side * 0.25,
          params.vFold,
          isDry ? dryBaseCol : baseCol,
          isDry ? dryMidCol : midCol,
          isDry ? dryTipCol : tipCol,
          hueJ,
          satJ,
          litJ,
          params.aoStrength * (1 - frac * 0.5),
          windPhase,
          {
            widthProfile: (t) => Math.sin(Math.pow(t, 0.52) * Math.PI) * (0.95 + 0.25 * (1 - t)),
            widthCols: 3,
          }
        );
      }
    }
  } else if (params.archetype === 'cactus') {
    // Fluted multi-ribbed 3D desert cacti with curved branching arms & fine 3D spines
    const ribs = lod === 2 ? 8 : 12;
    const radSegs = ribs * 2;
    const hSegs = Math.max(6, segments);
    const tmpC = new THREE.Color();
    const spineCol = stemCol.clone();

    const appendRibbedColumn = (
      pts: THREE.Vector3[],
      baseR: number,
      yaw: number,
      hueJ: number,
      satJ: number,
      litJ: number,
      windPhase: number,
      addSpines: boolean
    ) => {
      const rings: number[][] = [];
      const up = new THREE.Vector3(0, 1, 0);
      const tan = new THREE.Vector3();
      const sideV = new THREE.Vector3();
      const binV = new THREE.Vector3();

      for (let s = 0; s < pts.length; s++) {
        const t = s / Math.max(1, pts.length - 1);
        const pt = pts[s];
        if (s < pts.length - 1) tan.subVectors(pts[s + 1], pt).normalize();
        else if (s > 0) tan.subVectors(pt, pts[s - 1]).normalize();

        if (Math.abs(tan.dot(up)) > 0.96) sideV.set(1, 0, 0).cross(tan).normalize();
        else sideV.copy(up).cross(tan).normalize();
        binV.copy(tan).cross(sideV).normalize();

        // Plump column / barrel silhouette with rounded dome top
        const dome = t > 0.78 ? Math.cos(((t - 0.78) / 0.22) * Math.PI * 0.46) : 1.0;
        const swell = 0.82 + 0.24 * Math.sin(t * Math.PI);
        const rBase = baseR * swell * dome;

        sampleBotanicalColor(t, baseCol, midCol, tipCol, hueJ, satJ, litJ, params.aoStrength, tmpC);
        const ww = Math.pow(Math.max(0, pt.y), 1.4) * 0.1;

        const ring: number[] = [];
        for (let k = 0; k < radSegs; k++) {
          const a = (k / radSegs) * Math.PI * 2 + yaw;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const isRidge = k % 2 === 0;
          const ribFactor = isRidge ? 1.0 + params.vFold * 0.26 : 1.0 - params.vFold * 0.17;
          const rad = rBase * ribFactor;
          const shade = isRidge ? 1.08 : 0.82;

          const dirX = sideV.x * ca + binV.x * sa;
          const dirY = sideV.y * ca + binV.y * sa;
          const dirZ = sideV.z * ca + binV.z * sa;

          const vx = pt.x + dirX * rad;
          const vy = pt.y + dirY * rad;
          const vz = pt.z + dirZ * rad;

          ring.push(
            foliageBuilder.addVertex(
              vx,
              vy,
              vz,
              k / radSegs,
              t,
              Math.min(1, tmpC.r * shade),
              Math.min(1, tmpC.g * shade),
              Math.min(1, tmpC.b * shade),
              ww,
              windPhase
            )
          );

          // 3-needle starburst spine clusters radiating from rib ridges
          if (addSpines && isRidge && lod < 2 && s > 0 && s < pts.length - 1 && (k % 4 === 0 || lod === 0)) {
            const spLen = baseR * 0.26;
            const spW = Math.max(0.0022, baseR * 0.018);
            const spDirs = lod === 0 ? [-0.35, 0, 0.35] : [0];
            for (const angOff of spDirs) {
              const v0 = stemBuilder.addVertex(
                vx - tan.x * spW,
                vy - tan.y * spW,
                vz - tan.z * spW,
                0,
                0,
                spineCol.r * 0.9,
                spineCol.g * 0.9,
                spineCol.b * 0.9,
                ww,
                windPhase
              );
              const v1 = stemBuilder.addVertex(
                vx + tan.x * spW,
                vy + tan.y * spW,
                vz + tan.z * spW,
                1,
                0,
                spineCol.r * 0.9,
                spineCol.g * 0.9,
                spineCol.b * 0.9,
                ww,
                windPhase
              );
              const v2 = stemBuilder.addVertex(
                vx + (dirX + tan.x * angOff) * spLen,
                vy + (dirY + tan.y * angOff + 0.28) * spLen,
                vz + (dirZ + tan.z * angOff) * spLen,
                0.5,
                1,
                Math.min(1, spineCol.r * 1.08),
                Math.min(1, spineCol.g * 1.08),
                Math.min(1, spineCol.b * 1.05),
                ww,
                windPhase
              );
              stemBuilder.addTri(v0, v1, v2);
            }
          }
        }
        rings.push(ring);
      }

      const lastPt = pts[pts.length - 1];
      const apexIdx = foliageBuilder.addVertex(
        lastPt.x,
        lastPt.y + baseR * 0.18,
        lastPt.z,
        0.5,
        1,
        Math.min(1, tmpC.r * 1.05),
        Math.min(1, tmpC.g * 1.05),
        Math.min(1, tmpC.b * 1.05),
        Math.pow(Math.max(0, lastPt.y), 1.4) * 0.1,
        windPhase
      );

      for (let s = 0; s < rings.length - 1; s++) {
        for (let k = 0; k < radSegs; k++) {
          const kn = (k + 1) % radSegs;
          foliageBuilder.addQuad(rings[s][k], rings[s][kn], rings[s + 1][kn], rings[s + 1][k]);
        }
      }
      const topRing = rings[rings.length - 1];
      for (let k = 0; k < radSegs; k++) {
        foliageBuilder.addTri(topRing[k], topRing[(k + 1) % radSegs], apexIdx);
      }
    };

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius,
        params.clumpTightness,
        i,
        count
      );
      const isHero = i === 0;
      const hVar = isHero ? 1.12 : 0.48 + rng() * (0.55 + params.heightVariance * 0.4);
      const colH = Math.max(0.22, effHeight * hVar);
      const baseR = Math.max(0.055, effWidth * (isHero ? 0.58 : 0.36 + rng() * 0.24));
      const tilt = isHero ? 0.03 : (0.06 + rng() * 0.24) * params.tiltSpread;
      const yaw = (i / Math.max(1, count)) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const windPhase = rng() * Math.PI * 2;
      const hueJ = (rng() - 0.5) * params.colorVariation * 0.22;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.28;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.2;

      const pts: THREE.Vector3[] = [];
      let cx = rx;
      let cy = 0;
      let cz = rz;
      const step = colH / hSegs;
      for (let s = 0; s <= hSegs; s++) {
        const t = s / hSegs;
        const p = tilt * (1 - t * 0.45) + effDroop * 0.12 * t * t;
        if (s > 0) {
          cx += Math.cos(yaw) * Math.sin(p) * step;
          cy += Math.cos(p) * step;
          cz += Math.sin(yaw) * Math.sin(p) * step;
        }
        pts.push(new THREE.Vector3(cx, cy, cz));
      }

      appendRibbedColumn(pts, baseR, yaw, hueJ, satJ, litJ, windPhase, true);

      // Iconic curved Saguaro arms when stemHeight > 0.15 and column is tall enough
      if (params.stemHeight > 0.15 && colH > 0.85 && (isHero || i < 3)) {
        const armCount = Math.min(3, Math.max(1, Math.round(params.stemHeight * 4)));
        for (let a = 0; a < armCount; a++) {
          const attachFrac = 0.38 + (a / Math.max(1, armCount)) * 0.24 + (rng() - 0.5) * 0.06;
          const aIdx = Math.min(pts.length - 2, Math.max(1, Math.floor(attachFrac * (pts.length - 1))));
          const start = pts[aIdx];
          const armYaw = yaw + (a * Math.PI * 2) / armCount + (rng() - 0.5) * 0.5;
          const armReach = baseR * (1.8 + rng() * 0.8);
          const armRise = colH * (0.34 + rng() * 0.18);
          const armR = baseR * 0.72;

          // Smooth elbow curve: outward horizontally then sweeping vertically upward
          const armPts: THREE.Vector3[] = [];
          const aSegs = 6;
          for (let k = 0; k <= aSegs; k++) {
            const kt = k / aSegs;
            const out = Math.sin(Math.min(1, kt * 1.6) * Math.PI * 0.5) * armReach;
            const upY = Math.pow(kt, 1.85) * armRise;
            armPts.push(
              new THREE.Vector3(
                start.x + Math.cos(armYaw) * out,
                start.y + upY,
                start.z + Math.sin(armYaw) * out
              )
            );
          }
          appendRibbedColumn(armPts, armR, armYaw, hueJ, satJ, litJ, windPhase, true);
        }
      }
    }
  } else if (params.archetype === 'moss') {
    // Organic bumpy velvety moss cushion mounds + hundreds of fine micro-moss sprigs
    const moundCount = Math.max(2, Math.min(10, Math.round(count / 24)));
    const tmpC = new THREE.Color();

    for (let m = 0; m < moundCount; m++) {
      const [mx, mz] =
        m === 0
          ? [0, 0]
          : sampleRootPosition(rng, params.patchShape, params.spreadRadius * 0.82, params.clumpTightness, m, moundCount);
      const mRad = (0.28 + rng() * 0.34) * Math.max(0.4, params.spreadRadius * 0.85);
      const mH = effHeight * (0.42 + rng() * 0.45);
      const rRings = lod === 2 ? 4 : 6;
      const rSlices = lod === 2 ? 12 : 18;
      const windPhase = rng() * Math.PI * 2;
      const mRows: number[][] = [];

      for (let r = 0; r < rRings; r++) {
        const frac = 1 - r / rRings; // 1 at ground rim -> small near top
        const phi = (r / rRings) * (Math.PI * 0.46);
        const ring: number[] = [];
        for (let s = 0; s < rSlices; s++) {
          const a = (s / rSlices) * Math.PI * 2;
          const bump = 1 + 0.14 * Math.sin(a * 3 + m * 2.1) + 0.08 * Math.cos(a * 5 + r * 1.4);
          const rad = mRad * Math.cos(phi) * bump;
          const vx = mx + Math.cos(a) * rad;
          const vz = mz + Math.sin(a) * rad;
          const vy = Math.max(0, mH * Math.sin(phi) * (0.92 + 0.16 * Math.sin(a * 4 + m)));
          const t = Math.min(1, vy / Math.max(0.05, mH));
          sampleBotanicalColor(t, baseCol, midCol, tipCol, (rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.06, params.aoStrength, tmpC);
          ring.push(foliageBuilder.addVertex(vx, vy, vz, (Math.cos(a) * frac) * 0.5 + 0.5, (Math.sin(a) * frac) * 0.5 + 0.5, tmpC.r, tmpC.g, tmpC.b, 0.04, windPhase));
        }
        mRows.push(ring);
      }
      sampleBotanicalColor(1, baseCol, midCol, tipCol, 0, 0, 0.05, params.aoStrength, tmpC);
      const topIdx = foliageBuilder.addVertex(mx, mH * 1.03, mz, 0.5, 0.5, tmpC.r, tmpC.g, tmpC.b, 0.04, windPhase);
      for (let r = 0; r < mRows.length - 1; r++) {
        for (let s = 0; s < rSlices; s++) {
          const sn = (s + 1) % rSlices;
          foliageBuilder.addQuad(mRows[r][s], mRows[r][sn], mRows[r + 1][sn], mRows[r + 1][s]);
        }
      }
      const lastRow = mRows[mRows.length - 1];
      for (let s = 0; s < rSlices; s++) {
        foliageBuilder.addTri(lastRow[s], lastRow[(s + 1) % rSlices], topIdx);
      }

      // Fuzzy moss sprigs sprouting across the mound surface
      const sprigs = Math.max(12, Math.round((count / moundCount) * (lod === 2 ? 0.45 : 1)));
      for (let sp = 0; sp < sprigs; sp++) {
        const a = rng() * Math.PI * 2;
        const d = Math.pow(rng(), 0.65) * mRad * 0.92;
        const sy = Math.max(0, mH * Math.sqrt(Math.max(0, 1 - (d / mRad) * (d / mRad))));
        const sx = mx + Math.cos(a) * d;
        const sz = mz + Math.sin(a) * d;
        appendBlade(
          foliageBuilder,
          new THREE.Vector3(sx, sy * 0.92, sz),
          rng() * Math.PI * 2,
          0.12 + rng() * 0.55,
          Math.max(0.05, effHeight * (0.2 + rng() * 0.25)),
          Math.max(0.014, effWidth * (0.65 + rng() * 0.5)),
          0.85,
          3,
          0.35 + effDroop * 0.3,
          0.15,
          0.3,
          0.35,
          baseCol,
          midCol,
          tipCol,
          (rng() - 0.5) * params.colorVariation * 0.3,
          (rng() - 0.5) * params.colorVariation * 0.4,
          (rng() - 0.5) * params.colorVariation * 0.35,
          params.aoStrength * 0.5,
          rng() * Math.PI * 2,
          { widthCols: 3, windScale: 0.35 }
        );
      }
    }
  } else if (params.archetype === 'aquatic') {
    // Water plants: floating V-notched Lily Pads with upturned rims + underwater stems (or tall swaying kelp ribbons)
    const tmpC = new THREE.Color();
    const isKelp = params.height > 0.95;

    if (isKelp) {
      // Swaying underwater kelp / pondweed ribbons
      for (let i = 0; i < count; i++) {
        const [rx, rz] = sampleRootPosition(rng, params.patchShape, params.spreadRadius, params.clumpTightness, i, count);
        const hVar = 1 - params.heightVariance * 0.5 + rng() * params.heightVariance;
        const kH = Math.max(0.4, effHeight * hVar);
        appendBlade(
          foliageBuilder,
          new THREE.Vector3(rx, 0, rz),
          rng() * Math.PI * 2,
          (0.06 + rng() * 0.28) * params.tiltSpread,
          kH,
          effWidth * (0.8 + rng() * 0.45),
          params.taper,
          Math.max(6, segments),
          effDroop * (0.65 + rng() * 0.5),
          params.curl,
          params.twist * (rng() - 0.5) * 3.0,
          params.vFold,
          baseCol,
          midCol,
          tipCol,
          (rng() - 0.5) * params.colorVariation * 0.3,
          (rng() - 0.5) * params.colorVariation * 0.4,
          (rng() - 0.5) * params.colorVariation * 0.35,
          params.aoStrength * 0.45,
          rng() * Math.PI * 2,
          {
            widthCols: lod === 0 ? 5 : 3,
            lateralBend: (rng() - 0.5) * 0.55,
            edgeWave: 0.22,
          }
        );
      }
    } else {
      // Floating V-notched Water Lily Pads resting on the water surface
      const padSlices = lod === 2 ? 14 : 24;
      for (let i = 0; i < count; i++) {
        const [px, pz] = sampleRootPosition(rng, params.patchShape, params.spreadRadius, params.clumpTightness * 0.4, i, count);
        const padR = Math.max(0.09, effWidth * (0.68 + rng() * 0.55));
        const notchAngle = rng() * Math.PI * 2;
        const notchGap = 0.24 + rng() * 0.14; // classic lily pad V-cutout
        const yOff = 0.015 + i * 0.0012; // tiny stagger to prevent z-fighting
        const windPhase = rng() * Math.PI * 2;
        const hueJ = (rng() - 0.5) * params.colorVariation * 0.28;
        const satJ = (rng() - 0.5) * params.colorVariation * 0.35;
        const litJ = (rng() - 0.5) * params.colorVariation * 0.28;

        sampleBotanicalColor(0.2, baseCol, midCol, tipCol, hueJ, satJ, litJ, params.aoStrength * 0.35, tmpC);
        const centerIdx = foliageBuilder.addVertex(px, yOff, pz, 0.5, 0.5, tmpC.r, tmpC.g, tmpC.b, 0.06, windPhase);

        const midRing: number[] = [];
        const outerRing: number[] = [];
        const sweep = Math.PI * 2 - notchGap;

        for (let s = 0; s <= padSlices; s++) {
          const frac = s / padSlices;
          const a = notchAngle + notchGap * 0.5 + frac * sweep;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const rimWave = 1 + 0.035 * Math.sin(a * 6 + i);
          const rimLift = padR * 0.08 * params.vFold;

          sampleBotanicalColor(0.6, baseCol, midCol, tipCol, hueJ, satJ, litJ, params.aoStrength * 0.2, tmpC);
          midRing.push(
            foliageBuilder.addVertex(
              px + ca * padR * 0.55 * rimWave,
              yOff + rimLift * 0.2,
              pz + sa * padR * 0.55 * rimWave,
              0.5 + ca * 0.28,
              0.5 + sa * 0.28,
              tmpC.r,
              tmpC.g,
              tmpC.b,
              0.08,
              windPhase
            )
          );

          sampleBotanicalColor(1.0, baseCol, midCol, tipCol, hueJ, satJ, litJ, 0, tmpC);
          outerRing.push(
            foliageBuilder.addVertex(
              px + ca * padR * rimWave,
              yOff + rimLift,
              pz + sa * padR * rimWave,
              0.5 + ca * 0.5,
              0.5 + sa * 0.5,
              tmpC.r,
              tmpC.g,
              tmpC.b,
              0.1,
              windPhase
            )
          );
        }

        for (let s = 0; s < padSlices; s++) {
          foliageBuilder.addTri(centerIdx, midRing[s], midRing[s + 1]);
          foliageBuilder.addQuad(midRing[s], outerRing[s], outerRing[s + 1], midRing[s + 1]);
        }
      }
    }
  } else if (params.archetype === 'mushroom') {
    // Forest Fungi & Toadstools: curved organic stalks + domed/bell 3D caps + underside gill skirts
    const capSlices = lod === 2 ? 12 : 20;
    const capRings = lod === 2 ? 4 : 6;
    const tmpC = new THREE.Color();
    const gillCol = stemCol.clone().lerp(new THREE.Color(0xffffff), 0.25);

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius,
        params.clumpTightness,
        i,
        count
      );
      const isHero = i === 0;
      const hVar = isHero ? 1.15 : 0.42 + rng() * (0.62 + params.heightVariance * 0.45);
      const stalkH = Math.max(0.12, effHeight * hVar);
      const capR = Math.max(0.06, effWidth * (isHero ? 0.62 : 0.35 + rng() * 0.38));
      const yaw = rng() * Math.PI * 2;
      const tilt = isHero ? 0.08 : (0.08 + rng() * 0.32) * params.tiltSpread;
      const windPhase = rng() * Math.PI * 2;

      // Curved organic mushroom stalk
      const sSegs = 5;
      const pts: THREE.Vector3[] = [];
      let sx = rx;
      let sy = 0;
      let sz = rz;
      const step = stalkH / sSegs;
      for (let s = 0; s <= sSegs; s++) {
        const t = s / sSegs;
        const p = tilt * (1 - t * 0.65) + effDroop * 0.22 * t;
        if (s > 0) {
          sx += Math.cos(yaw) * Math.sin(p) * step;
          sy += Math.cos(p) * step;
          sz += Math.sin(yaw) * Math.sin(p) * step;
        }
        pts.push(new THREE.Vector3(sx, sy, sz));
      }

      const stalkBaseR = capR * 0.28;
      const stalkTopR = capR * 0.16;
      appendStemTube(stemBuilder, pts, stalkBaseR, stalkTopR, lod === 2 ? 5 : 8, stemCol, params.aoStrength, windPhase);

      // Sculpted mushroom cap centered at stalk apex
      const top = pts[pts.length - 1];
      const capH = capR * (0.45 + params.vFold * 0.55);
      const ww = Math.pow(Math.max(0, top.y), 1.35) * 0.3;
      const hueJ = (rng() - 0.5) * params.colorVariation * 0.25;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.3;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.24;

      const capRows: number[][] = [];
      for (let r = 0; r < capRings; r++) {
        const t = r / capRings; // 0 = rim -> 1 = near apex
        const phi = t * (Math.PI * 0.46);
        const rad = capR * Math.cos(phi) * (1 + 0.04 * Math.sin(t * Math.PI));
        const cy = top.y - capH * 0.12 + capH * Math.sin(phi);
        sampleBotanicalColor(t, baseCol, midCol, tipCol, hueJ, satJ, litJ, params.aoStrength * 0.3, tmpC);

        const row: number[] = [];
        for (let s = 0; s < capSlices; s++) {
          const a = (s / capSlices) * Math.PI * 2 + yaw;
          const rimWobble = r === 0 ? 1 + 0.06 * Math.sin(a * 5 + i) : 1;
          row.push(
            foliageBuilder.addVertex(
              top.x + Math.cos(a) * rad * rimWobble,
              cy,
              top.z + Math.sin(a) * rad * rimWobble,
              0.5 + Math.cos(a) * (1 - t) * 0.5,
              0.5 + Math.sin(a) * (1 - t) * 0.5,
              tmpC.r,
              tmpC.g,
              tmpC.b,
              ww,
              windPhase
            )
          );
        }
        capRows.push(row);
      }

      sampleBotanicalColor(1, baseCol, midCol, tipCol, hueJ, satJ, litJ, 0, tmpC);
      const apexIdx = foliageBuilder.addVertex(top.x, top.y + capH * 0.9, top.z, 0.5, 0.5, tmpC.r, tmpC.g, tmpC.b, ww, windPhase);

      for (let r = 0; r < capRows.length - 1; r++) {
        for (let s = 0; s < capSlices; s++) {
          const sn = (s + 1) % capSlices;
          foliageBuilder.addQuad(capRows[r][s], capRows[r][sn], capRows[r + 1][sn], capRows[r + 1][s]);
        }
      }
      const topCapRow = capRows[capRows.length - 1];
      for (let s = 0; s < capSlices; s++) {
        foliageBuilder.addTri(topCapRow[s], topCapRow[(s + 1) % capSlices], apexIdx);
      }

      // Underside radial gill cone connecting outer rim back to stalk top
      const gillCenter = stemBuilder.addVertex(
        top.x,
        top.y - capH * 0.04,
        top.z,
        0.5,
        0.5,
        gillCol.r * 0.78,
        gillCol.g * 0.78,
        gillCol.b * 0.78,
        ww,
        windPhase
      );
      const gillRim: number[] = [];
      for (let s = 0; s < capSlices; s++) {
        const a = (s / capSlices) * Math.PI * 2 + yaw;
        const rimWobble = 1 + 0.06 * Math.sin(a * 5 + i);
        const ridge = s % 2 === 0 ? 1.0 : 0.88;
        gillRim.push(
          stemBuilder.addVertex(
            top.x + Math.cos(a) * capR * rimWobble,
            top.y - capH * 0.12,
            top.z + Math.sin(a) * capR * rimWobble,
            s / capSlices,
            1,
            gillCol.r * ridge,
            gillCol.g * ridge,
            gillCol.b * ridge,
            ww,
            windPhase
          )
        );
      }
      for (let s = 0; s < capSlices; s++) {
        stemBuilder.addTri(gillCenter, gillRim[(s + 1) % capSlices], gillRim[s]);
      }
    }
  } else if (params.archetype === 'palm') {
    // Palms & Cycads: ringed woody trunk(s) -> sweeping radial crown of pinnate fronds
    const trunkCount = Math.max(1, Math.min(4, Math.round(count / 6)));
    const frondsPerCrown = Math.max(6, Math.round((count / trunkCount) * 1.1));
    const leafletSegs = Math.max(2, Math.round(segments * 0.45));
    const pairs = Math.max(5, Math.round(params.leafPairs * (lod === 2 ? 0.6 : 1)));

    for (let tr = 0; tr < trunkCount; tr++) {
      const [rx, rz] =
        tr === 0
          ? [0, 0]
          : sampleRootPosition(rng, params.patchShape, params.spreadRadius * 0.5, 0.7, tr, trunkCount);
      const trunkH = Math.max(0.22, effHeight * Math.max(0.18, params.stemHeight) * (tr === 0 ? 1.0 : 0.75 + rng() * 0.25));
      const leanYaw = rng() * Math.PI * 2;
      const tSegs = 6;
      const tPts: THREE.Vector3[] = [];
      let tx = rx;
      let ty = 0;
      let tz = rz;
      for (let s = 0; s <= tSegs; s++) {
        const f = s / tSegs;
        const bend = 0.08 + 0.16 * f;
        if (s > 0) {
          tx += Math.cos(leanYaw) * Math.sin(bend) * (trunkH / tSegs);
          ty += Math.cos(bend) * (trunkH / tSegs);
          tz += Math.sin(leanYaw) * Math.sin(bend) * (trunkH / tSegs);
        }
        tPts.push(new THREE.Vector3(tx, ty, tz));
      }
      const windPhase = rng() * Math.PI * 2;
      appendStemTube(
        stemBuilder,
        tPts,
        Math.max(0.06, effWidth * 1.45),
        Math.max(0.04, effWidth * 0.95),
        lod === 2 ? 6 : 9,
        stemCol,
        params.aoStrength,
        windPhase
      );

      const crown = tPts[tPts.length - 1];
      const goldenAngle = 2.39996323;
      for (let f = 0; f < frondsPerCrown; f++) {
        const layer = f / Math.max(1, frondsPerCrown - 1);
        const yaw = f * goldenAngle + (rng() - 0.5) * 0.22;
        const frondLen = effHeight * (0.58 + layer * 0.32) * (0.9 + rng() * 0.2);
        const tilt = (0.24 + layer * 0.72) * params.tiltSpread;
        const fDroop = effDroop * (0.85 + rng() * 0.3);
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);

        const spinePts: THREE.Vector3[] = [];
        let sx = crown.x;
        let sy = crown.y;
        let sz = crown.z;
        const step = frondLen / segments;
        for (let s = 0; s <= segments; s++) {
          const st = s / segments;
          const p = tilt + fDroop * Math.pow(st, 1.45) + params.curl * Math.pow(st, 2.5);
          if (s > 0) {
            sx += cosY * Math.sin(p) * step;
            sy += Math.cos(p) * step;
            sz += sinY * Math.sin(p) * step;
          }
          spinePts.push(new THREE.Vector3(sx, sy, sz));
        }
        appendStemTube(stemBuilder, spinePts, 0.018, 0.004, 4, stemCol, params.aoStrength * 0.4, windPhase);

        const hueJ = (rng() - 0.5) * params.colorVariation * 0.28;
        const satJ = (rng() - 0.5) * params.colorVariation * 0.35;
        const litJ = (rng() - 0.5) * params.colorVariation * 0.3;

        for (let p = 0; p < pairs; p++) {
          const frac = 0.14 + ((p + 0.5) / pairs) * 0.84;
          const fIdx = Math.min(segments - 1, Math.floor(frac * segments));
          const attach = new THREE.Vector3().lerpVectors(spinePts[fIdx], spinePts[fIdx + 1], frac * segments - fIdx);
          const env = Math.sin(Math.pow((p + 0.5) / (pairs + 0.5), 0.7) * Math.PI);
          const lLen = frondLen * 0.3 * params.leafSize * (0.35 + env * 0.85);
          const lW = lLen * 0.18;

          for (const side of [-1, 1]) {
            appendBlade(
              foliageBuilder,
              attach,
              yaw + side * (Math.PI * 0.38 - frac * 0.18),
              Math.PI * 0.32 + frac * 0.24,
              lLen,
              lW,
              0.92,
              leafletSegs,
              0.42 + fDroop * 0.18,
              0.15,
              side * 0.25,
              params.vFold,
              baseCol,
              midCol,
              tipCol,
              hueJ,
              satJ,
              litJ,
              params.aoStrength * 0.35,
              windPhase,
              { widthCols: 3 }
            );
          }
        }
      }
    }
  } else if (params.archetype === 'berry') {
    // Berry & Fruit Shrub: woody branching bush laden with glossy 3D spherical berry clusters
    const berryCol = new THREE.Color(params.flowerColor);
    const berryHi = berryCol.clone().lerp(new THREE.Color(0xffffff), 0.28);
    const leafSegs = Math.max(2, Math.round(segments * 0.45));
    const leavesPerTwig = Math.max(3, Math.round(params.leafPairs * (lod === 2 ? 0.55 : 1)));

    const appendBerrySphere = (center: THREE.Vector3, rad: number, ww: number, wp: number) => {
      const slices = lod === 2 ? 5 : 7;
      const topIdx = flowerBuilder.addVertex(center.x, center.y + rad, center.z, 0.5, 1, berryHi.r, berryHi.g, berryHi.b, ww, wp);
      const botIdx = flowerBuilder.addVertex(center.x, center.y - rad, center.z, 0.5, 0, berryCol.r * 0.72, berryCol.g * 0.72, berryCol.b * 0.72, ww, wp);
      const upper: number[] = [];
      const lower: number[] = [];
      for (let s = 0; s < slices; s++) {
        const a = (s / slices) * Math.PI * 2;
        const ca = Math.cos(a) * rad * 0.86;
        const sa = Math.sin(a) * rad * 0.86;
        upper.push(flowerBuilder.addVertex(center.x + ca, center.y + rad * 0.38, center.z + sa, s / slices, 0.7, berryHi.r * 0.94, berryHi.g * 0.94, berryHi.b * 0.94, ww, wp));
        lower.push(flowerBuilder.addVertex(center.x + ca, center.y - rad * 0.38, center.z + sa, s / slices, 0.3, berryCol.r * 0.88, berryCol.g * 0.88, berryCol.b * 0.88, ww, wp));
      }
      for (let s = 0; s < slices; s++) {
        const sn = (s + 1) % slices;
        flowerBuilder.addTri(upper[s], upper[sn], topIdx);
        flowerBuilder.addQuad(lower[s], lower[sn], upper[sn], upper[s]);
        flowerBuilder.addTri(lower[sn], lower[s], botIdx);
      }
    };

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(rng, params.patchShape, params.spreadRadius * 0.7, params.clumpTightness, i, count);
      const yaw = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.6;
      const layerFrac = i / Math.max(1, count - 1);
      const branchLen = Math.max(0.28, effHeight * (0.65 + layerFrac * 0.42) * (1 - params.heightVariance * 0.4 + rng() * params.heightVariance * 0.8));
      const tilt = (0.14 + layerFrac * 0.68) * params.tiltSpread;
      const windPhase = rng() * Math.PI * 2;
      const isDry = rng() < params.dryRatio;

      const bSegs = 5;
      const pts: THREE.Vector3[] = [];
      let bx = rx;
      let by = 0;
      let bz = rz;
      for (let s = 0; s <= bSegs; s++) {
        const t = s / bSegs;
        const p = tilt + effDroop * 0.48 * t * t;
        if (s > 0) {
          bx += Math.cos(yaw) * Math.sin(p) * (branchLen / bSegs);
          by += Math.cos(p) * (branchLen / bSegs);
          bz += Math.sin(yaw) * Math.sin(p) * (branchLen / bSegs);
        }
        pts.push(new THREE.Vector3(bx, by, bz));
      }
      appendStemTube(stemBuilder, pts, 0.014, 0.0045, 4, stemCol, params.aoStrength, windPhase);

      const hueJ = (rng() - 0.5) * params.colorVariation * 0.3;
      const satJ = (rng() - 0.5) * params.colorVariation * 0.4;
      const litJ = (rng() - 0.5) * params.colorVariation * 0.32;

      for (let l = 0; l < leavesPerTwig; l++) {
        const frac = 0.28 + (l / Math.max(1, leavesPerTwig - 1)) * 0.72;
        const fIdx = frac * (pts.length - 1);
        const i0 = Math.min(pts.length - 2, Math.floor(fIdx));
        const attach = new THREE.Vector3().lerpVectors(pts[i0], pts[i0 + 1], fIdx - i0);
        const lLen = 0.16 * params.leafSize * (0.8 + rng() * 0.4);
        appendBlade(
          foliageBuilder,
          attach,
          yaw + l * 2.39996,
          0.45 + rng() * 0.65,
          lLen,
          lLen * 0.58,
          0.7,
          leafSegs,
          0.35,
          0.18,
          (rng() - 0.5) * 0.4,
          params.vFold,
          isDry ? dryBaseCol : baseCol,
          isDry ? dryMidCol : midCol,
          isDry ? dryTipCol : tipCol,
          hueJ,
          satJ,
          litJ,
          params.aoStrength * 0.45,
          windPhase,
          { widthProfile: (t) => Math.sin(Math.pow(t, 0.62) * Math.PI), widthCols: 3 }
        );

        // Cluster of 2–3 glossy berries tucked beside upper leaves
        if (frac > 0.52 && l % 2 === 0) {
          const bRad = Math.max(0.018, params.flowerSize * 0.24);
          const ww = Math.pow(Math.max(0, attach.y), 1.35);
          for (let b = 0; b < 3; b++) {
            const ba = b * 2.1 + yaw;
            appendBerrySphere(
              new THREE.Vector3(
                attach.x + Math.cos(ba) * bRad * 1.4,
                attach.y - bRad * 0.4 + (b === 0 ? bRad * 0.5 : 0),
                attach.z + Math.sin(ba) * bRad * 1.4
              ),
              bRad * (0.85 + rng() * 0.3),
              ww,
              windPhase
            );
          }
        }
      }
    }
  } else if (params.archetype === 'bamboo') {
    // Segmented hollow-look Bamboo culms with visible nodal rings + upper feathery leaf fans
    const culmSegs = Math.max(6, segments);
    const leafFanCount = Math.max(3, Math.round(params.leafPairs * 0.65));

    for (let i = 0; i < count; i++) {
      const [rx, rz] = sampleRootPosition(rng, params.patchShape, params.spreadRadius, params.clumpTightness, i, count);
      const culmH = Math.max(0.6, effHeight * (0.72 + rng() * (0.35 + params.heightVariance * 0.4)));
      const yaw = rng() * Math.PI * 2;
      const tilt = (0.02 + rng() * 0.14) * params.tiltSpread;
      const windPhase = rng() * Math.PI * 2;
      const baseR = Math.max(0.018, effWidth * (0.65 + rng() * 0.45));

      const pts: THREE.Vector3[] = [];
      let cx = rx;
      let cy = 0;
      let cz = rz;
      const step = culmH / culmSegs;
      for (let s = 0; s <= culmSegs; s++) {
        const t = s / culmSegs;
        const p = tilt + effDroop * 0.28 * t * t;
        if (s > 0) {
          cx += Math.cos(yaw) * Math.sin(p) * step;
          cy += Math.cos(p) * step;
          cz += Math.sin(yaw) * Math.sin(p) * step;
        }
        pts.push(new THREE.Vector3(cx, cy, cz));
      }

      // Main segmented culm
      appendStemTube(stemBuilder, pts, baseR, baseR * 0.35, lod === 2 ? 5 : 8, stemCol, params.aoStrength, windPhase);

      // Raised bamboo nodal rings + feathery leaf fans at upper nodes
      const nodeRingCol = stemCol.clone().multiplyScalar(0.75);
      for (let s = 1; s < culmSegs; s++) {
        const frac = s / culmSegs;
        const p = pts[s];
        const nr = baseR * (1 - frac * 0.62) * 1.18;
        appendStemTube(
          stemBuilder,
          [new THREE.Vector3(p.x, p.y - 0.012, p.z), new THREE.Vector3(p.x, p.y + 0.012, p.z)],
          nr,
          nr,
          lod === 2 ? 5 : 8,
          nodeRingCol,
          params.aoStrength * 0.4,
          windPhase
        );

        if (frac >= Math.max(0.28, params.stemHeight)) {
          const twigYaw = yaw + s * 2.2 + (rng() - 0.5) * 0.4;
          const hueJ = (rng() - 0.5) * params.colorVariation * 0.3;
          const satJ = (rng() - 0.5) * params.colorVariation * 0.35;
          const litJ = (rng() - 0.5) * params.colorVariation * 0.3;

          for (let lf = 0; lf < leafFanCount; lf++) {
            const fanSpread = ((lf / Math.max(1, leafFanCount - 1)) - 0.5) * 1.35;
            const lLen = 0.24 * params.leafSize * (0.75 + rng() * 0.45);
            appendBlade(
              foliageBuilder,
              p,
              twigYaw + fanSpread,
              0.55 + rng() * 0.55,
              lLen,
              lLen * 0.22,
              0.92,
              3,
              0.48 + effDroop * 0.2,
              0.16,
              fanSpread * 0.3,
              params.vFold,
              baseCol,
              midCol,
              tipCol,
              hueJ,
              satJ,
              litJ,
              params.aoStrength * 0.35,
              windPhase,
              { widthCols: 3 }
            );
          }
        }
      }
    }
  }

  // Sculpted 3D Flowers layer
  if (params.flowersEnabled && params.flowerCount > 0) {
    const fCount = Math.max(1, Math.round(params.flowerCount * countScale));
    for (let i = 0; i < fCount; i++) {
      const [rx, rz] = sampleRootPosition(
        rng,
        params.patchShape,
        params.spreadRadius * 0.85,
        params.clumpTightness * 0.7,
        i,
        fCount
      );
      const fHeight = effHeight * (0.76 + rng() * 0.38);
      appendFlower(
        flowerBuilder,
        stemBuilder,
        new THREE.Vector3(rx, 0, rz),
        rng() * Math.PI * 2,
        0.08 + rng() * 0.34,
        fHeight,
        params.flowerSize * (0.82 + rng() * 0.36),
        flowerCol,
        flowerCenterCol,
        stemCol,
        params.aoStrength,
        rng() * Math.PI * 2,
        rng,
        lod,
        params.flowerPetals
      );
    }
  }

  // Apply baked prevailing wind lean across all geometry builders so exported meshes keep the lean
  if (params.windLean > 0.001) {
    const leanRad = (params.windLeanAngle * Math.PI) / 180;
    const lx = Math.cos(leanRad);
    const lz = Math.sin(leanRad);
    const leanAmt = params.windLean * 0.42;
    for (const b of [foliageBuilder, stemBuilder, flowerBuilder]) {
      const pos = b.positions;
      for (let i = 0; i < pos.length; i += 3) {
        const y = Math.max(0, pos[i + 1]);
        const bend = Math.pow(y, 1.55) * leanAmt;
        pos[i] += lx * bend;
        pos[i + 2] += lz * bend;
        pos[i + 1] = Math.max(0, pos[i + 1] - bend * bend * 0.18);
      }
    }
  }

  // Optional Snow / Frost dusting baked into upper vertex colors (exports cleanly to GLB/OBJ/PLY)
  if (params.snowAmount > 0.005) {
    const snowR = 0.93;
    const snowG = 0.96;
    const snowB = 1.0;
    const maxY = Math.max(0.25, effHeight);
    for (const b of [foliageBuilder, stemBuilder, flowerBuilder]) {
      const pos = b.positions;
      const col = b.colors;
      for (let i = 0; i < pos.length; i += 3) {
        const hFrac = Math.min(1, Math.max(0, pos[i + 1] / maxY));
        const frost = Math.min(1, Math.pow(hFrac, 1.35) * params.snowAmount * 1.35);
        if (frost > 0.01) {
          col[i] = col[i] + (snowR - col[i]) * frost;
          col[i + 1] = col[i + 1] + (snowG - col[i + 1]) * frost;
          col[i + 2] = col[i + 2] + (snowB - col[i + 2]) * frost;
        }
      }
    }
  }

  const windUniforms: WindUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.45 },
    uWindSpeed: { value: 1.4 },
  };

  const group = new THREE.Group();
  group.name = `FloraGenerator_${params.presetId}`;

  const textures = getBotanicalTextures(params.textureStyle, params.textureResolution);
  const disposables: Array<{ dispose: () => void }> = [];
  let totalTris = 0;
  let totalVerts = 0;
  let drawCalls = 0;

  // Apply UV repeat to procedural maps too
  textures.map.repeat.set(params.uvRepeatX, params.uvRepeatY);
  textures.normalMap.repeat.set(params.uvRepeatX, params.uvRepeatY);
  textures.roughnessMap.repeat.set(params.uvRepeatX, params.uvRepeatY);

  const foliageMap = params.customAlbedoUrl
    ? getCustomTexture(params.customAlbedoUrl, true, params.uvRepeatX, params.uvRepeatY)
    : textures.map;
  const foliageNormal = params.customNormalUrl
    ? getCustomTexture(params.customNormalUrl, false, params.uvRepeatX, params.uvRepeatY)
    : textures.normalMap;
  const foliageRoughness = params.customRoughnessUrl
    ? getCustomTexture(params.customRoughnessUrl, false, params.uvRepeatX, params.uvRepeatY)
    : textures.roughnessMap;

  const useVertexColors = !params.customAlbedoUrl || params.customTintWithGradient;

  if (foliageBuilder.positions.length > 0) {
    const geo = foliageBuilder.toBufferGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: useVertexColors,
      map: foliageMap,
      normalMap: foliageNormal,
      normalScale: new THREE.Vector2(params.normalStrength, params.normalStrength),
      roughnessMap: foliageRoughness,
      roughness: params.roughness,
      metalness: params.metalness,
      emissive: new THREE.Color(params.emissiveColor),
      emissiveIntensity: params.emissiveStrength,
      envMapIntensity: 0.85,
      alphaTest: params.customAlbedoUrl && params.customAlphaCutout ? 0.45 : 0,
      side: THREE.DoubleSide,
    });
    applyBotanicalShader(mat, windUniforms, params.sssStrength);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Foliage';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(geo, mat);
    totalTris += foliageBuilder.indices.length / 3;
    totalVerts += foliageBuilder.positions.length / 3;
    drawCalls++;
  }

  if (stemBuilder.positions.length > 0) {
    const geo = stemBuilder.toBufferGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: Math.min(0.92, params.roughness + 0.12),
      metalness: 0.0,
      envMapIntensity: 0.65,
      side: THREE.FrontSide,
    });
    applyBotanicalShader(mat, windUniforms, 0.12);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Stems';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(geo, mat);
    totalTris += stemBuilder.indices.length / 3;
    totalVerts += stemBuilder.positions.length / 3;
    drawCalls++;
  }

  if (flowerBuilder.positions.length > 0) {
    const geo = flowerBuilder.toBufferGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.01,
      emissive: new THREE.Color(params.emissiveColor),
      emissiveIntensity: params.emissiveStrength * 0.85,
      envMapIntensity: 0.75,
      side: THREE.DoubleSide,
    });
    applyBotanicalShader(mat, windUniforms, 0.42);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Flowers';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(geo, mat);
    totalTris += flowerBuilder.indices.length / 3;
    totalVerts += flowerBuilder.positions.length / 3;
    drawCalls++;
  }

  const buildMs = Math.max(0.1, performance.now() - t0);

  return {
    group,
    stats: {
      triangles: Math.round(totalTris),
      vertices: Math.round(totalVerts),
      buildMs: Number(buildMs.toFixed(1)),
      drawCalls,
    },
    windUniforms,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
