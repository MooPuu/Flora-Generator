import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { generatePlant, GeneratedPlantResult } from '../engine/generator';
import { CameraAngle, LodLevel, MeshStats, PlantParams, SceneSettings, ThemeMode } from '../engine/types';

export interface ViewportHandle {
  resetCamera: () => void;
  setCameraAngle: (angle: CameraAngle) => void;
  getPlantGroup: () => THREE.Group | null;
  capturePNG: (transparent: boolean) => string | null;
}

interface Viewport3DProps {
  params: PlantParams;
  lod: LodLevel;
  sceneSettings: SceneSettings;
  theme: ThemeMode;
  onStats: (stats: MeshStats) => void;
}

interface LightingConfig {
  bgDark: number;
  bgLight: number;
  fogDark: number;
  fogLight: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
}

const LIGHTING_CONFIGS: Record<SceneSettings['lighting'], LightingConfig> = {
  studio: {
    bgDark: 0x0b1015,
    bgLight: 0xe6edf2,
    fogDark: 0x0b1015,
    fogLight: 0xe6edf2,
    sunColor: 0xfff8eb,
    sunIntensity: 2.35,
    sunPos: [4.5, 7.5, 5.2],
    hemiSky: 0xdff1ff,
    hemiGround: 0x263529,
    hemiIntensity: 1.05,
    rimColor: 0x7dd3fc,
    rimIntensity: 0.75,
  },
  daylight: {
    bgDark: 0x10202b,
    bgLight: 0xdcecf7,
    fogDark: 0x10202b,
    fogLight: 0xdcecf7,
    sunColor: 0xfffaf0,
    sunIntensity: 2.85,
    sunPos: [6, 9, 4],
    hemiSky: 0xbfe4ff,
    hemiGround: 0x3b4d2b,
    hemiIntensity: 1.2,
    rimColor: 0xa7f3d0,
    rimIntensity: 0.5,
  },
  golden: {
    bgDark: 0x171214,
    bgLight: 0xf4e6d8,
    fogDark: 0x171214,
    fogLight: 0xf4e6d8,
    sunColor: 0xffb36b,
    sunIntensity: 3.1,
    sunPos: [7.5, 3.2, 4.5],
    hemiSky: 0xffd7b5,
    hemiGround: 0x3b2c20,
    hemiIntensity: 0.9,
    rimColor: 0xfde68a,
    rimIntensity: 0.85,
  },
  twilight: {
    bgDark: 0x090d1a,
    bgLight: 0xd7dff0,
    fogDark: 0x090d1a,
    fogLight: 0xd7dff0,
    sunColor: 0x93c5fd,
    sunIntensity: 1.9,
    sunPos: [-5, 6.5, 4.5],
    hemiSky: 0x818cf8,
    hemiGround: 0x162421,
    hemiIntensity: 0.95,
    rimColor: 0x34d399,
    rimIntensity: 1.1,
  },
};

export const Viewport3D = forwardRef<ViewportHandle, Viewport3DProps>(function Viewport3D(
  { params, lod, sceneSettings, theme, onStats },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const plantResultRef = useRef<GeneratedPlantResult | null>(null);
  const lightsRef = useRef<{
    sun: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
    rim: THREE.DirectionalLight;
  } | null>(null);
  const groundRef = useRef<{
    disc: THREE.Mesh;
    grid: THREE.GridHelper;
  } | null>(null);
  const sceneSettingsRef = useRef(sceneSettings);
  sceneSettingsRef.current = sceneSettings;

  useImperativeHandle(ref, () => ({
    resetCamera() {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      cam.position.set(2.35, 1.55, 2.55);
      ctrl.target.set(0, 0.55, 0);
      ctrl.update();
    },
    setCameraAngle(angle: CameraAngle) {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      if (angle === 'front') {
        cam.position.set(0, 0.9, 3.2);
        ctrl.target.set(0, 0.62, 0);
      } else if (angle === 'top') {
        cam.position.set(0.01, 3.8, 0.25);
        ctrl.target.set(0, 0.25, 0);
      } else if (angle === 'low') {
        cam.position.set(2.4, 0.42, 2.1);
        ctrl.target.set(0, 0.72, 0);
      } else {
        cam.position.set(2.35, 1.55, 2.55);
        ctrl.target.set(0, 0.55, 0);
      }
      ctrl.update();
    },
    getPlantGroup() {
      return plantResultRef.current?.group ?? null;
    },
    capturePNG(transparent: boolean) {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return null;

      const prevBg = scene.background;
      const prevFog = scene.fog;
      const ground = groundRef.current;
      const prevDiscVis = ground?.disc.visible ?? false;
      const prevGridVis = ground?.grid.visible ?? false;

      if (transparent) {
        scene.background = null;
        scene.fog = null;
        if (ground) {
          ground.disc.visible = false;
          ground.grid.visible = false;
        }
        renderer.setClearAlpha(0);
      }

      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');

      if (transparent) {
        scene.background = prevBg;
        scene.fog = prevFog;
        if (ground) {
          ground.disc.visible = prevDiscVis;
          ground.grid.visible = prevGridVis;
        }
        renderer.setClearAlpha(1);
        renderer.render(scene, camera);
      }

      return dataUrl;
    },
  }));

  // Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.05,
      80
    );
    camera.position.set(2.35, 1.55, 2.55);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Procedural PMREM studio environment for lifelike PBR reflections & soft fill
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.65;
    controls.maxDistance = 12;
    controls.target.set(0, 0.55, 0);
    controls.update();
    controlsRef.current = controls;

    // Lights
    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x263529, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff8eb, 2.35);
    sun.position.set(4.5, 7.5, 5.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 20;
    const d = 2.2;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 2.5;
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.75);
    rim.position.set(-4.5, 3.2, -4.5);
    scene.add(rim);

    lightsRef.current = { sun, hemi, rim };

    // Soft radial fade alpha map so ground disc blends seamlessly into horizon
    const fadeCanvas = document.createElement('canvas');
    fadeCanvas.width = 256;
    fadeCanvas.height = 256;
    const fCtx = fadeCanvas.getContext('2d')!;
    const radGrad = fCtx.createRadialGradient(128, 128, 20, 128, 128, 126);
    radGrad.addColorStop(0, '#ffffff');
    radGrad.addColorStop(0.55, '#dcdcdc');
    radGrad.addColorStop(1, '#000000');
    fCtx.fillStyle = radGrad;
    fCtx.fillRect(0, 0, 256, 256);
    const groundAlpha = new THREE.CanvasTexture(fadeCanvas);

    // Ground disc + subtle grid
    const discGeo = new THREE.CircleGeometry(4.6, 64);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x262d26,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      alphaMap: groundAlpha,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.receiveShadow = true;
    disc.position.y = -0.002;
    scene.add(disc);

    const grid = new THREE.GridHelper(6, 24, 0x3b5c49, 0x223029);
    grid.position.y = 0.001;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    scene.add(grid);

    groundRef.current = { disc, grid };

    // Resize observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Animation loop
    const clock = new THREE.Clock();
    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const s = sceneSettingsRef.current;

      controls.autoRotate = s.autoRotate;
      controls.autoRotateSpeed = s.autoRotateSpeed;
      controls.update();

      const currentPlant = plantResultRef.current;
      if (currentPlant) {
        if (s.windEnabled) {
          currentPlant.windUniforms.uTime.value += dt;
          currentPlant.windUniforms.uWindStrength.value = s.windStrength;
          currentPlant.windUniforms.uWindSpeed.value = s.windSpeed;
        } else {
          currentPlant.windUniforms.uWindStrength.value = 0;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      discGeo.dispose();
      discMat.dispose();
      groundAlpha.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update lighting, sun angle, exposure, shadows, background & ground
  useEffect(() => {
    const scene = sceneRef.current;
    const lights = lightsRef.current;
    const ground = groundRef.current;
    const renderer = rendererRef.current;
    if (!scene || !lights || !ground || !renderer) return;

    const cfg = LIGHTING_CONFIGS[sceneSettings.lighting];
    const isDark = theme === 'dark';
    const bgHex = isDark ? cfg.bgDark : cfg.bgLight;
    const fogHex = isDark ? cfg.fogDark : cfg.fogLight;

    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(fogHex, 0.065);

    const az = (sceneSettings.sunAzimuth * Math.PI) / 180;
    const el = (sceneSettings.sunElevation * Math.PI) / 180;
    const dist = 9.5;
    lights.sun.color.setHex(cfg.sunColor);
    lights.sun.intensity = cfg.sunIntensity;
    lights.sun.position.set(
      Math.cos(el) * Math.cos(az) * dist,
      Math.sin(el) * dist,
      Math.cos(el) * Math.sin(az) * dist
    );
    lights.sun.castShadow = sceneSettings.shadowsEnabled;
    renderer.toneMappingExposure = sceneSettings.exposure;

    lights.hemi.color.setHex(cfg.hemiSky);
    lights.hemi.groundColor.setHex(cfg.hemiGround);
    lights.hemi.intensity = cfg.hemiIntensity;
    lights.rim.color.setHex(cfg.rimColor);
    lights.rim.intensity = cfg.rimIntensity;

    const discMat = ground.disc.material as THREE.MeshStandardMaterial;
    if (sceneSettings.ground === 'none') {
      ground.disc.visible = false;
      ground.grid.visible = false;
    } else if (sceneSettings.ground === 'grid') {
      ground.disc.visible = true;
      discMat.color.setHex(isDark ? 0x12181d : 0xd8e2ea);
      ground.grid.visible = true;
    } else if (sceneSettings.ground === 'soil') {
      ground.disc.visible = true;
      discMat.color.setHex(isDark ? 0x26201a : 0x6b5a48);
      ground.grid.visible = false;
    } else {
      ground.disc.visible = true;
      discMat.color.setHex(isDark ? 0x1e2c1d : 0x5c7d48);
      ground.grid.visible = false;
    }
  }, [
    sceneSettings.lighting,
    sceneSettings.ground,
    sceneSettings.sunAzimuth,
    sceneSettings.sunElevation,
    sceneSettings.exposure,
    sceneSettings.shadowsEnabled,
    theme,
  ]);

  // Regenerate procedural plant whenever params or LOD change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (plantResultRef.current) {
      scene.remove(plantResultRef.current.group);
      plantResultRef.current.dispose();
    }

    const result = generatePlant(params, lod);
    result.group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.wireframe = sceneSettingsRef.current.wireframe;
      }
    });

    scene.add(result.group);
    plantResultRef.current = result;
    onStats(result.stats);
  }, [params, lod, onStats]);

  // Toggle wireframe without regenerating geometry
  useEffect(() => {
    const current = plantResultRef.current;
    if (!current) return;
    current.group.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.wireframe = sceneSettings.wireframe;
      }
    });
  }, [sceneSettings.wireframe]);

  return (
    <div
      ref={containerRef}
      className="viewport-canvas"
      aria-label="3D Plant & Grass Viewport"
    />
  );
});
