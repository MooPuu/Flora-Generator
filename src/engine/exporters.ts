import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { ExportScale, PlantParams } from './types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
          if (output instanceof ArrayBuffer) {
            resolve(output);
          } else {
            const json = JSON.stringify(output);
            resolve(new TextEncoder().encode(json).buffer);
          }
        },
        (err) => reject(err),
        { binary: true }
      );
    });

    const blob = new Blob([result], { type: 'model/gltf-binary' });
    triggerDownload(blob, `${filenameBase}.glb`);
  } finally {
    clean.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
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
    const blob = new Blob([objText], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${filenameBase}.obj`);
  } finally {
    clean.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
  }
}

export function exportPresetJSON(params: PlantParams, filenameBase: string): void {
  const payload = {
    app: 'Flora Generator',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    params,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${filenameBase}.json`);
}

export function exportSnapshotPNG(dataUrl: string, filenameBase: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filenameBase}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
