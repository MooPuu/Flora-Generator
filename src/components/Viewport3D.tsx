import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { generatePlant, GeneratedPlantResult } from '../engine/generator';
import { getBotanicalTextures, getCustomTexture } from '../engine/textures';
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
  skyTopDark: number;
  skyHorizonDark: number;
  skyBottomDark: number;
  skyTopLight: number;
  skyHorizonLight: number;
  skyBottomLight: number;
  sunColor: number;
  sunIntensity: number;
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
}

const LIGHTING_CONFIGS: Record<SceneSettings['lighting'], LightingConfig> = {
  studio: {
    skyTopDark: 0x0a1118,
    skyHorizonDark: 0x16222c,
    skyBottomDark: 0x090e12,
    skyTopLight: 0xd5e4f0,
    skyHorizonLight: 0xf1f6fa,
    skyBottomLight: 0xdbe5ec,
    sunColor: 0xfff6e8,
    sunIntensity: 2.55,
    fillColor: 0x9bd0ff,
    fillIntensity: 0.78,
    rimColor: 0xb8f5d2,
    rimIntensity: 1.15,
    hemiSky: 0xe2f2ff,
    hemiGround: 0x2d4230,
    hemiIntensity: 1.12,
  },
  daylight: {
    skyTopDark: 0x0d2136,
    skyHorizonDark: 0x1c3a4f,
    skyBottomDark: 0x0d191e,
    skyTopLight: 0x8ec5f0,
    skyHorizonLight: 0xe2f2fb,
    skyBottomLight: 0xc9dec6,
    sunColor: 0xfffaf0,
    sunIntensity: 3.0,
    fillColor: 0x8fd4ff,
    fillIntensity: 0.92,
    rimColor: 0xd9f99d,
    rimIntensity: 0.95,
    hemiSky: 0xc8ebff,
    hemiGround: 0x455c32,
    hemiIntensity: 1.25,
  },
  golden: {
    skyTopDark: 0x18111c,
    skyHorizonDark: 0x3b231e,
    skyBottomDark: 0x120e0d,
    skyTopLight: 0xc9b4d4,
    skyHorizonLight: 0xfbe2c8,
    skyBottomLight: 0xdcc6b0,
    sunColor: 0xffab5e,
    sunIntensity: 3.35,
    fillColor: 0xa5b4fc,
    fillIntensity: 0.72,
    rimColor: 0xfde047,
    rimIntensity: 1.4,
    hemiSky: 0xffd7b5,
    hemiGround: 0x453121,
    hemiIntensity: 0.95,
  },
  twilight: {
    skyTopDark: 0x070b18,
    skyHorizonDark: 0x14213d,
    skyBottomDark: 0x060a12,
    skyTopLight: 0x9aa8cf,
    skyHorizonLight: 0xdbe3f5,
    skyBottomLight: 0xc4cee3,
    sunColor: 0x93c5fd,
    sunIntensity: 2.1,
    fillColor: 0x6366f1,
    fillIntensity: 0.85,
    rimColor: 0x34d399,
    rimIntensity: 1.45,
    hemiSky: 0x93a8f8,
    hemiGround: 0x1a2e28,
    hemiIntensity: 1.0,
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
  const skyDomeRef = useRef<{
    mesh: THREE.Mesh;
    uniforms: {
      uTopColor: { value: THREE.Color };
      uHorizonColor: { value: THREE.Color };
      uBottomColor: { value: THREE.Color };
    };
  } | null>(null);
  const lightsRef = useRef<{
    sun: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
  } | null>(null);
  const groundRef = useRef<{
    disc: THREE.Mesh;
    grid: THREE.GridHelper;
    defaultTex: THREE.CanvasTexture;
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
      const sky = skyDomeRef.current;
      const prevDiscVis = ground?.disc.visible ?? false;
      const prevGridVis = ground?.grid.visible ?? false;
      const prevSkyVis = sky?.mesh.visible ?? false;

      if (transparent) {
        scene.background = null;
        scene.fog = null;
        if (sky) sky.mesh.visible = false;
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
        if (sky) sky.mesh.visible = prevSkyVis;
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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.05,
      100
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

    // Smooth atmospheric studio sky dome (zenith -> horizon -> ground bounce)
    const skyUniforms = {
      uTopColor: { value: new THREE.Color(0x0a1118) },
      uHorizonColor: { value: new THREE.Color(0x16222c) },
      uBottomColor: { value: new THREE.Color(0x090e12) },
    };
    const skyGeo = new THREE.SphereGeometry(42, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uBottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = h >= 0.0
            ? mix(uHorizonColor, uTopColor, pow(h, 0.55))
            : mix(uHorizonColor, uBottomColor, pow(-h, 0.65));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.name = 'SkyDome';
    scene.add(skyMesh);
    skyDomeRef.current = { mesh: skyMesh, uniforms: skyUniforms };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.65;
    controls.maxDistance = 12;
    controls.target.set(0, 0.55, 0);
    controls.update();
    controlsRef.current = controls;

    // 4-Light Botanical Studio Rig: Hemisphere + Key Sun + Cool Sky Fill + Rim Backlight
    const hemi = new THREE.HemisphereLight(0xe2f2ff, 0x2d4230, 1.12);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e8, 2.55);
    sun.position.set(4.5, 7.5, 5.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 20;
    const d = 2.4;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.024;
    sun.shadow.radius = 2.6;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0x9bd0ff, 0.78);
    fill.position.set(-5.5, 4.2, 3.5);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xb8f5d2, 1.15);
    rim.position.set(-3.5, 3.8, -5.8);
    scene.add(rim);

    lightsRef.current = { sun, fill, rim, hemi };

    // Soft radial fade alpha map so ground disc blends seamlessly into horizon
    const fadeCanvas = document.createElement('canvas');
    fadeCanvas.width = 256;
    fadeCanvas.height = 256;
    const fCtx = fadeCanvas.getContext('2d')!;
    const radGrad = fCtx.createRadialGradient(128, 128, 24, 128, 128, 126);
    radGrad.addColorStop(0, '#ffffff');
    radGrad.addColorStop(0.55, '#dcdcdc');
    radGrad.addColorStop(1, '#000000');
    fCtx.fillStyle = radGrad;
    fCtx.fillRect(0, 0, 256, 256);
    const groundAlpha = new THREE.CanvasTexture(fadeCanvas);

    // Subtle procedural organic ground texture
    const gTexCanvas = document.createElement('canvas');
    gTexCanvas.width = 256;
    gTexCanvas.height = 256;
    const gCtx = gTexCanvas.getContext('2d')!;
    gCtx.fillStyle = '#ececec';
    gCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const gx = (Math.sin(i * 91.7) * 0.5 + 0.5) * 256;
      const gy = (Math.cos(i * 53.3) * 0.5 + 0.5) * 256;
      gCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
      gCtx.fillRect(gx, gy, 3, 3);
    }
    const groundDetailTex = new THREE.CanvasTexture(gTexCanvas);
    groundDetailTex.wrapS = THREE.RepeatWrapping;
    groundDetailTex.wrapT = THREE.RepeatWrapping;
    groundDetailTex.repeat.set(6, 6);

    const discGeo = new THREE.CircleGeometry(5.0, 64);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x262d26,
      map: groundDetailTex,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      alphaMap: groundAlpha,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.receiveShadow = true;
    disc.position.y = -0.002;
    scene.add(disc);

    const grid = new THREE.GridHelper(6.5, 26, 0x3b5c49, 0x223029);
    grid.position.y = 0.001;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.28;
    scene.add(grid);

    groundRef.current = { disc, grid, defaultTex: groundDetailTex };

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
      skyGeo.dispose();
      skyMat.dispose();
      discGeo.dispose();
      discMat.dispose();
      groundAlpha.dispose();
      groundDetailTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update lighting, sky dome, sun angle, exposure, shadows & ground
  useEffect(() => {
    const scene = sceneRef.current;
    const lights = lightsRef.current;
    const ground = groundRef.current;
    const renderer = rendererRef.current;
    const sky = skyDomeRef.current;
    if (!scene || !lights || !ground || !renderer || !sky) return;

    const cfg = LIGHTING_CONFIGS[sceneSettings.lighting];
    const isDark = theme === 'dark';

    const topHex = isDark ? cfg.skyTopDark : cfg.skyTopLight;
    const horHex = isDark ? cfg.skyHorizonDark : cfg.skyHorizonLight;
    const botHex = isDark ? cfg.skyBottomDark : cfg.skyBottomLight;

    sky.uniforms.uTopColor.value.setHex(topHex);
    sky.uniforms.uHorizonColor.value.setHex(horHex);
    sky.uniforms.uBottomColor.value.setHex(botHex);

    scene.background = new THREE.Color(horHex);
    scene.fog = new THREE.FogExp2(horHex, 0.042);

    const az = (sceneSettings.sunAzimuth * Math.PI) / 180;
    const el = (sceneSettings.sunElevation * Math.PI) / 180;
    const dist = 9.5;
    const sx = Math.cos(el) * Math.cos(az) * dist;
    const sy = Math.sin(el) * dist;
    const sz = Math.cos(el) * Math.sin(az) * dist;

    lights.sun.color.setHex(cfg.sunColor);
    lights.sun.intensity = cfg.sunIntensity;
    lights.sun.position.set(sx, sy, sz);
    lights.sun.castShadow = sceneSettings.shadowsEnabled;

    // Position opposite cool fill & rim backlight relative to sun azimuth
    lights.fill.color.setHex(cfg.fillColor);
    lights.fill.intensity = cfg.fillIntensity;
    lights.fill.position.set(-sx * 0.75, Math.max(3.0, sy * 0.55), sz * 0.65);

    lights.rim.color.setHex(cfg.rimColor);
    lights.rim.intensity = cfg.rimIntensity;
    lights.rim.position.set(-sx * 0.85, Math.max(2.6, sy * 0.45), -sz * 0.85);

    lights.hemi.color.setHex(cfg.hemiSky);
    lights.hemi.groundColor.setHex(cfg.hemiGround);
    lights.hemi.intensity = cfg.hemiIntensity;

    renderer.toneMappingExposure = sceneSettings.exposure;

    const discMat = ground.disc.material as THREE.MeshStandardMaterial;
    const rep = sceneSettings.groundRepeat || 4;
    ground.defaultTex.repeat.set(rep, rep);

    if (sceneSettings.ground === 'none') {
      ground.disc.visible = false;
      ground.grid.visible = false;
    } else if (sceneSettings.ground === 'custom' && sceneSettings.customGroundUrl) {
      ground.disc.visible = true;
      ground.grid.visible = false;
      const customTex = getCustomTexture(sceneSettings.customGroundUrl, true, rep, rep);
      discMat.map = customTex;
      discMat.normalMap = null;
      discMat.color.setHex(0xffffff);
      discMat.roughness = 0.85;
      discMat.metalness = 0.0;
      discMat.needsUpdate = true;
    } else if (sceneSettings.ground === 'water') {
      ground.disc.visible = true;
      ground.grid.visible = false;
      discMat.map = ground.defaultTex;
      discMat.normalMap = null;
      discMat.color.setHex(isDark ? 0x103542 : 0x2b758c);
      discMat.roughness = 0.1;
      discMat.metalness = 0.22;
      discMat.needsUpdate = true;
    } else if (sceneSettings.ground === 'sand') {
      ground.disc.visible = true;
      ground.grid.visible = false;
      discMat.map = ground.defaultTex;
      discMat.normalMap = null;
      discMat.color.setHex(isDark ? 0x5c4c36 : 0xd9c298);
      discMat.roughness = 0.94;
      discMat.metalness = 0.0;
      discMat.needsUpdate = true;
    } else if (sceneSettings.ground === 'bark') {
      ground.disc.visible = true;
      ground.grid.visible = false;
      const barkSet = getBotanicalTextures('bark', 512);
      barkSet.map.repeat.set(rep, rep);
      barkSet.normalMap.repeat.set(rep, rep);
      discMat.map = barkSet.map;
      discMat.normalMap = barkSet.normalMap;
      discMat.color.setHex(isDark ? 0x4f3b2b : 0x8a694e);
      discMat.roughness = 0.88;
      discMat.metalness = 0.0;
      discMat.needsUpdate = true;
    } else if (sceneSettings.ground === 'grid') {
      ground.disc.visible = true;
      ground.grid.visible = true;
      discMat.map = ground.defaultTex;
      discMat.normalMap = null;
      discMat.color.setHex(isDark ? 0x162027 : 0xdce6ee);
      discMat.roughness = 0.9;
      discMat.metalness = 0.0;
      discMat.needsUpdate = true;
    } else if (sceneSettings.ground === 'soil') {
      ground.disc.visible = true;
      ground.grid.visible = false;
      discMat.map = ground.defaultTex;
      discMat.normalMap = null;
      discMat.color.setHex(isDark ? 0x2e241b : 0x7a6550);
      discMat.roughness = 0.94;
      discMat.metalness = 0.0;
      discMat.needsUpdate = true;
    } else {
      // meadow moss
      ground.disc.visible = true;
      ground.grid.visible = false;
      const mossSet = getBotanicalTextures('moss', 512);
      mossSet.map.repeat.set(rep, rep);
      mossSet.normalMap.repeat.set(rep, rep);
      discMat.map = mossSet.map;
      discMat.normalMap = mossSet.normalMap;
      discMat.color.setHex(isDark ? 0x243b21 : 0x5c8547);
      discMat.roughness = 0.88;
      discMat.metalness = 0.0;
      discMat.needsUpdate = true;
    }
  }, [
    sceneSettings.lighting,
    sceneSettings.ground,
    sceneSettings.customGroundUrl,
    sceneSettings.groundRepeat,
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
