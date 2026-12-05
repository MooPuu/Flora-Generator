import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { PLYExporter } from 'three/addons/exporters/PLYExporter.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { ExportScale, PlantParams } from './types';
import { getBotanicalTextures } from './textures';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/**
 * Clone the plant group with standard glTF-compliant attributes
 * (removes custom wind shader attributes so Blender/Unity/Unreal/Godot
 * import with zero warnings).
 */
function cloneCleanForExport(source: THREE.Group, scale: ExportScale = 1): THREE.Group {
  const cleanGroup = new THREE.Group();
  cleanGroup.name = source.name || 'FloraGenerator_Plant';

  source.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const geo = child.geometry.clone();
      if (geo.hasAttribute('aWind')) {
        geo.deleteAttribute('aWind');
      }
      if (scale !== 1) {
        geo.scale(scale, scale, scale);
      }
      const srcMat = child.material as THREE.MeshStandardMaterial;
      const mat = new THREE.MeshStandardMaterial({
        name: `${child.name}_Mat`,
        vertexColors: srcMat.vertexColors,
        map: srcMat.map ?? null,
        normalMap: srcMat.normalMap ?? null,
        normalScale: srcMat.normalScale ? srcMat.normalScale.clone() : new THREE.Vector2(1, 1),
        roughnessMap: srcMat.roughnessMap ?? null,
        roughness: srcMat.roughness,
        metalness: srcMat.metalness,
        emissive: srcMat.emissive ? srcMat.emissive.clone() : new THREE.Color(0x000000),
        emissiveIntensity: srcMat.emissiveIntensity ?? 0,
        alphaTest: srcMat.alphaTest,
        side: srcMat.side,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = child.name;
      cleanGroup.add(mesh);
    }
  });

  return cleanGroup;
}

function disposeClean(group: THREE.Group) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }
  });
}

export async function exportPlantGLB(
  group: THREE.Group,
  filenameBase: string,
  scale: ExportScale = 1
): Promise<void> {
  const exporter = new GLTFExporter();
  const clean = cloneCleanForExport(group, scale);
  try {
    const result = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        clean,
        (output) => {
          if (output instanceof ArrayBuffer) resolve(output);
          else resolve(new TextEncoder().encode(JSON.stringify(output)).buffer);
        },
        (err) => reject(err),
        { binary: true }
      );
    });
    triggerDownload(new Blob([result], { type: 'model/gltf-binary' }), `${filenameBase}.glb`);
  } finally {
    disposeClean(clean);
  }
}

export async function exportPlantGLTF(
  group: THREE.Group,
  filenameBase: string,
  scale: ExportScale = 1
): Promise<void> {
  const exporter = new GLTFExporter();
  const clean = cloneCleanForExport(group, scale);
  try {
    const result = await new Promise<string>((resolve, reject) => {
      exporter.parse(
        clean,
        (output) => resolve(JSON.stringify(output, null, 2)),
        (err) => reject(err),
        { binary: false }
      );
    });
    triggerDownload(new Blob([result], { type: 'model/gltf+json' }), `${filenameBase}.gltf`);
  } finally {
    disposeClean(clean);
  }
}

export function exportPlantOBJ(
  group: THREE.Group,
  filenameBase: string,
  scale: ExportScale = 1
): void {
  const exporter = new OBJExporter();
  const clean = cloneCleanForExport(group, scale);
  try {
    const objText = exporter.parse(clean);
    triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${filenameBase}.obj`);
  } finally {
    disposeClean(clean);
  }
}

export function exportPlantSTL(
  group: THREE.Group,
  filenameBase: string,
  scale: ExportScale = 1
): void {
  const exporter = new STLExporter();
  const clean = cloneCleanForExport(group, scale);
  try {
    const binary = exporter.parse(clean, { binary: true });
    triggerDownload(new Blob([binary.buffer as ArrayBuffer], { type: 'application/octet-stream' }), `${filenameBase}.stl`);
  } finally {
    disposeClean(clean);
  }
}

export async function exportPlantPLY(
  group: THREE.Group,
  filenameBase: string,
  scale: ExportScale = 1
): Promise<void> {
  const exporter = new PLYExporter();
  const clean = cloneCleanForExport(group, scale);
  try {
    const result = await new Promise<ArrayBuffer | string>((resolve) => {
      exporter.parse(
        clean,
        (res) => resolve(res),
        { binary: true, excludeAttributes: [] }
      );
    });
    const blob =
      result instanceof ArrayBuffer
        ? new Blob([result], { type: 'application/octet-stream' })
        : new Blob([result], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${filenameBase}.ply`);
  } finally {
    disposeClean(clean);
  }
}

export async function exportPlantUSDZ(
  group: THREE.Group,
  filenameBase: string,
  scale: ExportScale = 1
): Promise<void> {
  const exporter = new USDZExporter();
  const clean = cloneCleanForExport(group, scale);
  try {
    const usdzBytes = await exporter.parseAsync(clean);
    triggerDownload(
      new Blob([usdzBytes.buffer as ArrayBuffer], { type: 'model/vnd.usdz+zip' }),
      `${filenameBase}.usdz`
    );
  } finally {
    disposeClean(clean);
  }
}

export async function exportPBRTexturePack(params: PlantParams, filenameBase: string): Promise<void> {
  const texSet = getBotanicalTextures(params.textureStyle, params.textureResolution);
  const maps: Array<[string, HTMLCanvasElement]> = [
    ['albedo', texSet.map.image as HTMLCanvasElement],
    ['normal', texSet.normalMap.image as HTMLCanvasElement],
    ['roughness', texSet.roughnessMap.image as HTMLCanvasElement],
  ];

  for (const [suffix, canvas] of maps) {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${filenameBase}-${params.textureStyle}-${params.textureResolution}px-${suffix}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    await new Promise((r) => setTimeout(r, 150));
  }
}

export function exportPresetJSON(params: PlantParams, filenameBase: string): void {
  const payload = {
    app: 'Flora Generator',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    params,
  };
  triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${filenameBase}.json`);
}

export function exportSnapshotPNG(dataUrl: string, filenameBase: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filenameBase}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
