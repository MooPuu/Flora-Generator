import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconContext,
  Plant,
  Leaf,
  FlowerLotus,
  SlidersHorizontal,
  Palette,
  SunHorizon,
  Export,
  Shuffle,
  Wind,
  ArrowsClockwise,
  Polygon,
  Crosshair,
  Sun,
  MoonStars,
  Camera,
  BookOpenText,
  Cube,
  FileCode,
  FolderOpen,
  FloppyDisk,
  CaretLeft,
  CaretRight,
  CheckCircle,
  Sparkle,
  Stack,
  ImageSquare,
  UploadSimple,
  Trash,
  ArrowCounterClockwise,
  Package,
  Compass,
  VideoCamera,
  ImagesSquare,
} from '@phosphor-icons/react';
import { Viewport3D, ViewportHandle } from './components/Viewport3D';
import {
  GlassColor,
  GlassDropdown,
  GlassSection,
  GlassSelectRow,
  GlassSlider,
  GlassToggle,
} from './components/GlassControls';
import { SetupGuideModal } from './components/SetupGuideModal';
import { AppliedTextureBundle, TextureLibraryModal } from './components/TextureLibraryModal';
import { BIOME_PALETTES, DEFAULT_PRESET, PLANT_PRESETS } from './engine/presets';
import { generatePlant } from './engine/generator';
import {
  exportPBRTexturePack,
  exportPlantGLB,
  exportPlantGLTF,
  exportPlantOBJ,
  exportPlantPLY,
  exportPlantSTL,
  exportPlantUSDZ,
  exportPresetJSON,
  exportSnapshotPNG,
} from './engine/exporters';
import {
  CameraAngle,
  ExportScale,
  GroundStyle,
  LightingPreset,
  LodLevel,
  MeshStats,
  PatchShape,
  PlantArchetype,
  PlantParams,
  SceneSettings,
  TextureResolution,
  TextureStyle,
  ThemeMode,
} from './engine/types';

type InspectorTab = 'plant' | 'look' | 'scene' | 'export';

export default function App() {
  const [params, setParams] = useState<PlantParams>(() => ({ ...DEFAULT_PRESET.params }));
  const [lod, setLod] = useState<LodLevel>(0);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeTab, setActiveTab] = useState<InspectorTab>('plant');
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [texLibOpen, setTexLibOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [stats, setStats] = useState<MeshStats>({
    triangles: 0,
    vertices: 0,
    buildMs: 0,
    drawCalls: 1,
  });
  const [sceneSettings, setSceneSettings] = useState<SceneSettings>({
    windEnabled: true,
    windStrength: 0.45,
    windSpeed: 1.4,
    autoRotate: false,
    autoRotateSpeed: 1.2,
    wireframe: false,
    shadowsEnabled: true,
    lighting: 'studio',
    sunAzimuth: 48,
    sunElevation: 52,
    exposure: 1.12,
    ground: 'grid',
    customGroundUrl: null,
    groundRepeat: 4,
    transparentBg: true,
    exportScale: 1,
  });

  const historyRef = useRef<{ past: PlantParams[]; future: PlantParams[] }>({
    past: [],
    future: [],
  });

  const viewportRef = useRef<ViewportHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const albedoInputRef = useRef<HTMLInputElement>(null);
  const normalInputRef = useRef<HTMLInputElement>(null);
  const roughnessInputRef = useRef<HTMLInputElement>(null);
  const groundTexInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const commitParams = useCallback((updater: (prev: PlantParams) => PlantParams) => {
    setParams((prev) => {
      const next = updater(prev);
      historyRef.current.past.push(prev);
      if (historyRef.current.past.length > 40) historyRef.current.past.shift();
      historyRef.current.future = [];
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.past.pop();
    if (!prev) return;
    setParams((curr) => {
      historyRef.current.future.push(curr);
      return prev;
    });
    showToast('Undid change');
  }, [showToast]);

  const handleRedo = useCallback(() => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    setParams((curr) => {
      historyRef.current.past.push(curr);
      return next;
    });
    showToast('Redid change');
  }, [showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const updateParam = useCallback(
    <K extends keyof PlantParams>(key: K, value: PlantParams[K]) => {
      commitParams((prev) => ({ ...prev, [key]: value }));
    },
    [commitParams]
  );

  const updateScene = useCallback(<K extends keyof SceneSettings>(key: K, value: SceneSettings[K]) => {
    setSceneSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const found = PLANT_PRESETS.find((p) => p.id === presetId);
      if (found) {
        commitParams(() => ({ ...found.params }));
        if (found.params.archetype === 'aquatic') {
          setSceneSettings((prev) => ({ ...prev, ground: 'water' }));
        } else if (found.params.archetype === 'cactus') {
          setSceneSettings((prev) => ({ ...prev, ground: 'sand' }));
        }
      }
    },
    [commitParams]
  );

  const handleResetPreset = useCallback(() => {
    const found = PLANT_PRESETS.find((p) => p.id === params.presetId) ?? DEFAULT_PRESET;
    commitParams(() => ({ ...found.params }));
    showToast(`Reset ${found.name}`);
  }, [params.presetId, commitParams, showToast]);

  const handleRandomizeSeed = useCallback(() => {
    const nextSeed = Math.floor(1 + Math.random() * 99999);
    commitParams((prev) => ({ ...prev, seed: nextSeed }));
  }, [commitParams]);

  const handleSmartMutate = useCallback(() => {
    commitParams((prev) => ({
      ...prev,
      seed: Math.floor(1 + Math.random() * 99999),
      height: Number(Math.max(0.25, Math.min(2.5, prev.height * (0.88 + Math.random() * 0.24))).toFixed(2)),
      droop: Number(Math.max(0.05, Math.min(2.1, prev.droop * (0.82 + Math.random() * 0.36))).toFixed(2)),
      twist: Number(Math.max(0, Math.min(2.0, prev.twist + (Math.random() - 0.5) * 0.25)).toFixed(2)),
      tiltSpread: Number(Math.max(0.15, Math.min(1.45, prev.tiltSpread * (0.88 + Math.random() * 0.24))).toFixed(2)),
    }));
    showToast('Mutated plant variation');
  }, [commitParams, showToast]);

  const presetOptions = useMemo(() => {
    const order = [
      'Grass',
      'Reeds & Grains',
      'Bamboo',
      'Ferns',
      'Palms & Cycads',
      'Broadleaf',
      'Bushes & Shrubs',
      'Berries & Fruits',
      'Vines',
      'Flowers',
      'Succulents',
      'Cacti',
      'Moss & Fungi',
      'Water & Aquatic',
      'Swamp & Wetland',
      'Crops & Herbs',
      'Winter & Alpine',
      'Sci-Fi & Alien',
    ];
    return [...PLANT_PRESETS]
      .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category))
      .map((p) => ({
        label: p.name,
        value: p.id,
        group: p.category,
      }));
  }, []);

  const filenameBase = `${params.presetId}-lod${lod}-s${params.seed}`;

  const handleExportGLB = async () => {
    const group = viewportRef.current?.getPlantGroup();
    if (!group) return;
    setIsExporting(true);
    try {
      await exportPlantGLB(group, filenameBase, sceneSettings.exportScale);
      showToast(`Exported ${filenameBase}.glb (${sceneSettings.exportScale}×)`);
    } catch {
      showToast('GLB export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAllLods = async () => {
    setIsExporting(true);
    try {
      for (const level of [0, 1, 2] as LodLevel[]) {
        const res = generatePlant(params, level);
        const name = `${params.presetId}-lod${level}-s${params.seed}`;
        await exportPlantGLB(res.group, name, sceneSettings.exportScale);
        res.dispose();
        await new Promise((r) => setTimeout(r, 180));
      }
      showToast('Exported Full, LOD1 & LOD2 GLBs');
    } catch {
      showToast('Batch LOD export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportOBJ = () => {
    const group = viewportRef.current?.getPlantGroup();
    if (!group) return;
    exportPlantOBJ(group, filenameBase, sceneSettings.exportScale);
    showToast(`Exported ${filenameBase}.obj (${sceneSettings.exportScale}×)`);
  };

  const handleExportGLTF = async () => {
    const group = viewportRef.current?.getPlantGroup();
    if (!group) return;
    setIsExporting(true);
    try {
      await exportPlantGLTF(group, filenameBase, sceneSettings.exportScale);
      showToast(`Exported ${filenameBase}.gltf`);
    } catch {
      showToast('GLTF export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSTL = () => {
    const group = viewportRef.current?.getPlantGroup();
    if (!group) return;
    exportPlantSTL(group, filenameBase, sceneSettings.exportScale);
    showToast(`Exported ${filenameBase}.stl`);
  };

  const handleExportPLY = async () => {
    const group = viewportRef.current?.getPlantGroup();
    if (!group) return;
    setIsExporting(true);
    try {
      await exportPlantPLY(group, filenameBase, sceneSettings.exportScale);
      showToast(`Exported ${filenameBase}.ply`);
    } catch {
      showToast('PLY export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportUSDZ = async () => {
    const group = viewportRef.current?.getPlantGroup();
    if (!group) return;
    setIsExporting(true);
    try {
      await exportPlantUSDZ(group, filenameBase, sceneSettings.exportScale);
      showToast(`Exported ${filenameBase}.usdz`);
    } catch {
      showToast('USDZ export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSeedPack = async () => {
    setIsExporting(true);
    try {
      for (let v = 0; v < 4; v++) {
        const seedVal = params.seed + v * 137;
        const res = generatePlant({ ...params, seed: seedVal }, lod);
        const name = `${params.presetId}-lod${lod}-var${v + 1}-s${seedVal}`;
        await exportPlantGLB(res.group, name, sceneSettings.exportScale);
        res.dispose();
        await new Promise((r) => setTimeout(r, 180));
      }
      showToast('Exported 4 Seed Variation GLBs');
    } catch {
      showToast('Seed pack export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportTexturePack = async () => {
    setIsExporting(true);
    try {
      await exportPBRTexturePack(params, filenameBase);
      showToast(`Exported ${params.textureResolution}px PBR Maps`);
    } catch {
      showToast('Texture pack export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSnapshot = () => {
    const dataUrl = viewportRef.current?.capturePNG(sceneSettings.transparentBg);
    if (!dataUrl) return;
    exportSnapshotPNG(dataUrl, filenameBase);
    showToast(`Saved ${filenameBase}.png`);
  };

  const handleSaveJSON = () => {
    exportPresetJSON(params, filenameBase);
    showToast(`Saved ${filenameBase}.json`);
  };

  const handleLoadJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const loadedParams = parsed.params ?? parsed;
        if (loadedParams && typeof loadedParams.count === 'number') {
          setParams((prev) => ({ ...prev, ...loadedParams }));
          showToast(`Loaded ${file.name}`);
        } else {
          showToast('Invalid preset JSON');
        }
      } catch {
        showToast('Could not parse JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadTexture = useCallback(
    (
      key: 'customAlbedoUrl' | 'customNormalUrl' | 'customRoughnessUrl',
      label: string
    ) =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          updateParam(key, String(reader.result));
          showToast(`Loaded ${label}: ${file.name}`);
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      },
    [updateParam, showToast]
  );

  const handleApplyLibraryTexture = useCallback(
    (bundle: AppliedTextureBundle) => {
      commitParams((prev) => ({
        ...prev,
        customAlbedoUrl: bundle.albedoUrl,
        customNormalUrl: bundle.normalUrl,
        customRoughnessUrl: bundle.roughnessUrl,
      }));
      showToast(`Applied ${bundle.label}`);
    },
    [commitParams, showToast]
  );

  const handleLoadGroundTexture = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        setSceneSettings((prev) => ({
          ...prev,
          ground: 'custom',
          customGroundUrl: String(reader.result),
        }));
        showToast(`Loaded ground texture: ${file.name}`);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    },
    [showToast]
  );

  const handleStats = useCallback((nextStats: MeshStats) => {
    setStats(nextStats);
  }, []);

  return (
    <IconContext.Provider value={{ weight: 'duotone', size: 16 }}>
      <div className="app-shell">
        {/* Full-bleed 3D Viewport */}
        <Viewport3D
          ref={viewportRef}
          params={params}
          lod={lod}
          sceneSettings={sceneSettings}
          theme={theme}
          onStats={handleStats}
        />

        {/* Toast feedback */}
        {toast && (
          <div className="glass-toast liquid-glass">
            <CheckCircle size={15} weight="duotone" style={{ color: 'var(--accent)' }} />
            <span>{toast}</span>
          </div>
        )}

        {/* Top-Left Compact Liquid Glass HUD: Brand + Stats + LOD */}
        <div className="hud-top-left">
          <div className="brand-pill liquid-glass">
            <div className="brand-icon">
              <Plant size={16} weight="duotone" />
            </div>
            <div className="brand-meta">
              <span className="brand-name">Flora Generator</span>
              <span className="brand-sub">3D Plant &amp; Grass Studio</span>
            </div>
          </div>

          <div className="stats-card liquid-glass">
            <div className="stats-grid">
              <div className="stat-item">
                <span className="stat-val">{stats.triangles.toLocaleString()}</span>
                <span className="stat-lbl">Tris</span>
              </div>
              <div className="stat-item">
                <span className="stat-val">{stats.vertices.toLocaleString()}</span>
                <span className="stat-lbl">Verts</span>
              </div>
              <div className="stat-item">
                <span className="stat-val">{stats.buildMs}ms</span>
                <span className="stat-lbl">Build</span>
              </div>
            </div>
            <div className="glass-segmented" aria-label="Level of Detail">
              {([0, 1, 2] as LodLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`glass-seg-btn ${lod === level ? 'active' : ''}`}
                  onClick={() => setLod(level)}
                >
                  {level === 0 ? 'Full' : `LOD${level}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom-Center Floating Liquid Glass Dock */}
        <div className="floating-dock liquid-glass" role="toolbar" aria-label="Quick Actions">
          <button
            type="button"
            className="dock-btn"
            onClick={handleRandomizeSeed}
            title="Randomize Seed"
          >
            <Shuffle size={15} weight="duotone" />
            <span>Seed</span>
          </button>

          <button
            type="button"
            className="dock-btn icon-only"
            onClick={handleSmartMutate}
            title="Smart Mutate Variation"
          >
            <Sparkle size={15} weight="duotone" />
          </button>

          <button
            type="button"
            className={`dock-btn ${sceneSettings.windEnabled ? 'active' : ''}`}
            onClick={() => updateScene('windEnabled', !sceneSettings.windEnabled)}
            title="Toggle Live Wind"
          >
            <Wind size={15} weight="duotone" />
            <span>Wind</span>
          </button>

          <button
            type="button"
            className={`dock-btn icon-only ${sceneSettings.autoRotate ? 'active' : ''}`}
            onClick={() => updateScene('autoRotate', !sceneSettings.autoRotate)}
            title="Auto-Rotate Camera"
          >
            <ArrowsClockwise size={15} weight="duotone" />
          </button>

          <button
            type="button"
            className={`dock-btn icon-only ${sceneSettings.wireframe ? 'active' : ''}`}
            onClick={() => updateScene('wireframe', !sceneSettings.wireframe)}
            title="Toggle Wireframe"
          >
            <Polygon size={15} weight="duotone" />
          </button>

          <button
            type="button"
            className="dock-btn icon-only"
            onClick={() => viewportRef.current?.resetCamera()}
            title="Reset Camera"
          >
            <Crosshair size={15} weight="duotone" />
          </button>

          <div className="dock-divider" />

          <button
            type="button"
            className="dock-btn icon-only"
            onClick={handleSnapshot}
            title="Save PNG Snapshot"
          >
            <Camera size={15} weight="duotone" />
          </button>

          <button
            type="button"
            className="dock-btn"
            onClick={() => setGuideOpen(true)}
            title="Engine & App Setup Guide"
          >
            <BookOpenText size={15} weight="duotone" />
            <span>Guide</span>
          </button>

          <div className="dock-divider" />

          <button
            type="button"
            className="dock-btn icon-only"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`}
            aria-label="Toggle Theme"
          >
            {theme === 'dark' ? (
              <Sun size={15} weight="duotone" />
            ) : (
              <MoonStars size={15} weight="duotone" />
            )}
          </button>
        </div>

        {/* Right Floating Liquid Glass Inspector */}
        <div className="inspector-shell">
          <button
            type="button"
            className="inspector-collapse-btn liquid-glass"
            onClick={() => setPanelCollapsed((c) => !c)}
            title={panelCollapsed ? 'Expand Inspector' : 'Collapse Inspector'}
            aria-label={panelCollapsed ? 'Expand Inspector' : 'Collapse Inspector'}
          >
            {panelCollapsed ? (
              <CaretLeft size={14} weight="duotone" />
            ) : (
              <CaretRight size={14} weight="duotone" />
            )}
          </button>

          {!panelCollapsed && (
            <aside className="inspector-panel liquid-glass" aria-label="Plant Inspector">
              <div className="inspector-header">
                {/* Preset Selector + Seed Randomizer */}
                <div className="preset-bar">
                  <GlassDropdown
                    value={params.presetId}
                    options={presetOptions}
                    onChange={handleSelectPreset}
                    ariaLabel="Botanical Preset"
                  />
                  <button
                    type="button"
                    className="icon-pill-btn"
                    onClick={handleRandomizeSeed}
                    title={`Randomize Seed (#${params.seed})`}
                  >
                    <Shuffle size={14} weight="duotone" />
                  </button>
                  <button
                    type="button"
                    className="icon-pill-btn"
                    onClick={handleResetPreset}
                    title="Reset to Preset Defaults"
                  >
                    <ArrowCounterClockwise size={14} weight="duotone" />
                  </button>
                </div>

                {/* 4 Compact Segmented Pill Tabs */}
                <div className="glass-segmented" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'plant'}
                    className={`glass-seg-btn ${activeTab === 'plant' ? 'active' : ''}`}
                    onClick={() => setActiveTab('plant')}
                  >
                    <Leaf size={13} weight="duotone" />
                    Plant
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'look'}
                    className={`glass-seg-btn ${activeTab === 'look' ? 'active' : ''}`}
                    onClick={() => setActiveTab('look')}
                  >
                    <Palette size={13} weight="duotone" />
                    Look
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'scene'}
                    className={`glass-seg-btn ${activeTab === 'scene' ? 'active' : ''}`}
                    onClick={() => setActiveTab('scene')}
                  >
                    <SunHorizon size={13} weight="duotone" />
                    Scene
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'export'}
                    className={`glass-seg-btn ${activeTab === 'export' ? 'active' : ''}`}
                    onClick={() => setActiveTab('export')}
                  >
                    <Export size={13} weight="duotone" />
                    Export
                  </button>
                </div>
              </div>

              <div className="inspector-scroll">
                {/* ==================== TAB: PLANT ==================== */}
                {activeTab === 'plant' && (
                  <>
                    <GlassSection
                      title="Structure & Clump"
                      icon={<Stack size={14} weight="duotone" />}
                    >
                      <GlassSelectRow<PlantArchetype>
                        label="Type"
                        value={params.archetype}
                        options={[
                          { label: 'Grass Blades', value: 'grass' },
                          { label: 'Marsh / Reed', value: 'reed' },
                          { label: 'Bamboo Culm', value: 'bamboo' },
                          { label: 'Fern / Frond', value: 'fern' },
                          { label: 'Palm / Cycad', value: 'palm' },
                          { label: 'Broadleaf', value: 'broadleaf' },
                          { label: 'Woody Bush', value: 'bush' },
                          { label: 'Berry Bush', value: 'berry' },
                          { label: 'Trailing Vine', value: 'vine' },
                          { label: 'Moss Mound', value: 'moss' },
                          { label: 'Forest Fungi', value: 'mushroom' },
                          { label: 'Water Plant', value: 'aquatic' },
                          { label: 'Succulent', value: 'succulent' },
                          { label: 'Desert Cactus', value: 'cactus' },
                        ]}
                        onChange={(v) => updateParam('archetype', v)}
                      />
                      <GlassSelectRow<PatchShape>
                        label="Patch"
                        value={params.patchShape}
                        options={[
                          { label: 'Clump', value: 'clump' },
                          { label: 'Circle', value: 'circle' },
                          { label: 'Square', value: 'square' },
                          { label: 'Ring', value: 'ring' },
                        ]}
                        onChange={(v) => updateParam('patchShape', v)}
                      />
                      <GlassSlider
                        label="Count"
                        value={params.count}
                        min={4}
                        max={320}
                        step={1}
                        onChange={(v) => updateParam('count', v)}
                      />
                      <GlassSlider
                        label="Spread"
                        value={params.spreadRadius}
                        min={0.05}
                        max={2.0}
                        step={0.02}
                        onChange={(v) => updateParam('spreadRadius', v)}
                      />
                      <GlassSlider
                        label="Tightness"
                        value={params.clumpTightness}
                        min={0}
                        max={1}
                        step={0.02}
                        onChange={(v) => updateParam('clumpTightness', v)}
                      />
                      <GlassSlider
                        label="Growth"
                        value={params.growthStage}
                        min={0.25}
                        max={1.4}
                        step={0.02}
                        onChange={(v) => updateParam('growthStage', v)}
                      />
                      <GlassSlider
                        label="Height"
                        value={params.height}
                        min={0.2}
                        max={2.6}
                        step={0.02}
                        onChange={(v) => updateParam('height', v)}
                      />
                      <GlassSlider
                        label="Variance"
                        value={params.heightVariance}
                        min={0}
                        max={0.8}
                        step={0.02}
                        onChange={(v) => updateParam('heightVariance', v)}
                      />
                      <GlassSlider
                        label="Seed"
                        value={params.seed}
                        min={1}
                        max={99999}
                        step={1}
                        onChange={(v) => updateParam('seed', v)}
                      />
                    </GlassSection>

                    <GlassSection
                      title="Blade & Curvature"
                      icon={<SlidersHorizontal size={14} weight="duotone" />}
                    >
                      <GlassSlider
                        label="Width"
                        value={params.width}
                        min={0.015}
                        max={0.75}
                        step={0.005}
                        onChange={(v) => updateParam('width', v)}
                      />
                      <GlassSlider
                        label="Taper"
                        value={params.taper}
                        min={0.1}
                        max={1.0}
                        step={0.02}
                        onChange={(v) => updateParam('taper', v)}
                      />
                      <GlassSlider
                        label="Droop"
                        value={params.droop}
                        min={0}
                        max={2.2}
                        step={0.02}
                        onChange={(v) => updateParam('droop', v)}
                      />
                      <GlassSlider
                        label="Tip Curl"
                        value={params.curl}
                        min={-0.8}
                        max={1.4}
                        step={0.02}
                        onChange={(v) => updateParam('curl', v)}
                      />
                      <GlassSlider
                        label="Splay"
                        value={params.tiltSpread}
                        min={0.1}
                        max={1.5}
                        step={0.02}
                        onChange={(v) => updateParam('tiltSpread', v)}
                      />
                      <GlassSlider
                        label="Twist"
                        value={params.twist}
                        min={0}
                        max={2.0}
                        step={0.02}
                        onChange={(v) => updateParam('twist', v)}
                      />
                      <GlassSlider
                        label="V-Fold"
                        value={params.vFold}
                        min={0}
                        max={1.0}
                        step={0.02}
                        onChange={(v) => updateParam('vFold', v)}
                      />
                      <GlassSlider
                        label="Segments"
                        value={params.segments}
                        min={3}
                        max={12}
                        step={1}
                        onChange={(v) => updateParam('segments', v)}
                      />
                    </GlassSection>

                    {(params.archetype === 'fern' ||
                      params.archetype === 'palm' ||
                      params.archetype === 'broadleaf' ||
                      params.archetype === 'bush' ||
                      params.archetype === 'berry' ||
                      params.archetype === 'bamboo' ||
                      params.archetype === 'vine' ||
                      params.archetype === 'cactus') && (
                      <GlassSection
                        title={params.archetype === 'cactus' ? 'Cactus Arms' : 'Frond & Stem Detail'}
                        icon={<Leaf size={14} weight="duotone" />}
                        defaultOpen={false}
                      >
                        {(params.archetype === 'fern' ||
                          params.archetype === 'palm' ||
                          params.archetype === 'bush' ||
                          params.archetype === 'berry' ||
                          params.archetype === 'bamboo' ||
                          params.archetype === 'vine') && (
                          <GlassSlider
                            label={
                              params.archetype === 'bush'
                                ? 'Twig Leaves'
                                : params.archetype === 'vine'
                                  ? 'Vine Leaves'
                                  : 'Leaf Pairs'
                            }
                            value={params.leafPairs}
                            min={3}
                            max={18}
                            step={1}
                            onChange={(v) => updateParam('leafPairs', v)}
                          />
                        )}
                        {params.archetype !== 'cactus' && (
                          <GlassSlider
                            label="Leaf Scale"
                            value={params.leafSize}
                            min={0.4}
                            max={2.0}
                            step={0.02}
                            onChange={(v) => updateParam('leafSize', v)}
                          />
                        )}
                        <GlassSlider
                          label={params.archetype === 'cactus' ? 'Arm Count' : 'Stem Ratio'}
                          value={params.stemHeight}
                          min={0}
                          max={0.75}
                          step={0.02}
                          onChange={(v) => updateParam('stemHeight', v)}
                        />
                      </GlassSection>
                    )}

                    <GlassSection
                      title="Natural Lean & Dryness"
                      icon={<Compass size={14} weight="duotone" />}
                      defaultOpen={false}
                    >
                      <GlassSlider
                        label="Dry Blades"
                        value={params.dryRatio}
                        min={0}
                        max={1}
                        step={0.02}
                        onChange={(v) => updateParam('dryRatio', v)}
                      />
                      <GlassSlider
                        label="Snow / Frost"
                        value={params.snowAmount}
                        min={0}
                        max={1}
                        step={0.02}
                        onChange={(v) => updateParam('snowAmount', v)}
                      />
                      <GlassSlider
                        label="Wind Lean"
                        value={params.windLean}
                        min={0}
                        max={1.2}
                        step={0.02}
                        onChange={(v) => updateParam('windLean', v)}
                      />
                      <GlassSlider
                        label="Lean Dir°"
                        value={params.windLeanAngle}
                        min={0}
                        max={360}
                        step={5}
                        onChange={(v) => updateParam('windLeanAngle', v)}
                      />
                    </GlassSection>

                    <GlassSection
                      title="Blooms & Flowers"
                      icon={<FlowerLotus size={14} weight="duotone" />}
                      defaultOpen={params.flowersEnabled}
                    >
                      <GlassToggle
                        label="Enable Blooms"
                        checked={params.flowersEnabled}
                        onChange={(v) => updateParam('flowersEnabled', v)}
                      />
                      {params.flowersEnabled && (
                        <>
                          <GlassSlider
                            label="Count"
                            value={params.flowerCount}
                            min={1}
                            max={48}
                            step={1}
                            onChange={(v) => updateParam('flowerCount', v)}
                          />
                          <GlassSlider
                            label="Size"
                            value={params.flowerSize}
                            min={0.05}
                            max={0.35}
                            step={0.01}
                            onChange={(v) => updateParam('flowerSize', v)}
                          />
                          <GlassSlider
                            label="Petals"
                            value={params.flowerPetals}
                            min={4}
                            max={12}
                            step={1}
                            onChange={(v) => updateParam('flowerPetals', v)}
                          />
                          <GlassColor
                            label="Petal"
                            value={params.flowerColor}
                            onChange={(v) => updateParam('flowerColor', v)}
                          />
                          <GlassColor
                            label="Center"
                            value={params.flowerCenterColor}
                            onChange={(v) => updateParam('flowerCenterColor', v)}
                          />
                        </>
                      )}
                    </GlassSection>
                  </>
                )}

                {/* ==================== TAB: LOOK ==================== */}
                {activeTab === 'look' && (
                  <>
                    <GlassSection
                      title="Foliage Gradient"
                      icon={<Palette size={14} weight="duotone" />}
                    >
                      <div className="palette-grid" aria-label="Biome Color Palettes">
                        {BIOME_PALETTES.map((pal) => (
                          <button
                            key={pal.id}
                            type="button"
                            className="palette-chip"
                            onClick={() =>
                              commitParams((prev) => ({
                                ...prev,
                                baseColor: pal.baseColor,
                                midColor: pal.midColor,
                                tipColor: pal.tipColor,
                                stemColor: pal.stemColor,
                                dryColor: pal.dryColor,
                              }))
                            }
                          >
                            <span
                              className="palette-dot"
                              style={{
                                background: `linear-gradient(135deg, ${pal.baseColor}, ${pal.tipColor})`,
                              }}
                            />
                            {pal.name}
                          </button>
                        ))}
                      </div>
                      <GlassColor
                        label="Base Color"
                        value={params.baseColor}
                        onChange={(v) => updateParam('baseColor', v)}
                      />
                      <GlassColor
                        label="Mid Color"
                        value={params.midColor}
                        onChange={(v) => updateParam('midColor', v)}
                      />
                      <GlassColor
                        label="Tip Color"
                        value={params.tipColor}
                        onChange={(v) => updateParam('tipColor', v)}
                      />
                      <GlassColor
                        label="Dry Color"
                        value={params.dryColor}
                        onChange={(v) => updateParam('dryColor', v)}
                      />
                      <GlassColor
                        label="Stem Color"
                        value={params.stemColor}
                        onChange={(v) => updateParam('stemColor', v)}
                      />
                      <GlassSlider
                        label="Variation"
                        value={params.colorVariation}
                        min={0}
                        max={0.4}
                        step={0.01}
                        onChange={(v) => updateParam('colorVariation', v)}
                      />
                      <GlassSlider
                        label="Root AO"
                        value={params.aoStrength}
                        min={0}
                        max={0.85}
                        step={0.02}
                        onChange={(v) => updateParam('aoStrength', v)}
                      />
                    </GlassSection>

                    <GlassSection
                      title="Surface & Texture Quality"
                      icon={<Sparkle size={14} weight="duotone" />}
                    >
                      <GlassSelectRow<TextureStyle>
                        label="Procedural"
                        value={params.textureStyle}
                        options={[
                          { label: 'Ribbed Grass', value: 'ribbed' },
                          { label: 'Veined Leaf', value: 'veined' },
                          { label: 'Serrated Fern', value: 'serrated' },
                          { label: 'Velvet Moss', value: 'moss' },
                          { label: 'Woody Bark', value: 'bark' },
                          { label: 'Smooth Waxy', value: 'smooth' },
                        ]}
                        onChange={(v) => updateParam('textureStyle', v)}
                      />
                      <div className="ctrl-row">
                        <span className="ctrl-label">Quality</span>
                        <div className="glass-segmented" style={{ flex: 1 }}>
                          {([256, 512, 1024, 2048] as TextureResolution[]).map((res) => (
                            <button
                              key={res}
                              type="button"
                              className={`glass-seg-btn ${params.textureResolution === res ? 'active' : ''}`}
                              onClick={() => updateParam('textureResolution', res)}
                            >
                              {res >= 1024 ? `${res / 1024}K` : `${res}`}
                            </button>
                          ))}
                        </div>
                      </div>
                      <GlassSlider
                        label="Roughness"
                        value={params.roughness}
                        min={0.15}
                        max={0.95}
                        step={0.02}
                        onChange={(v) => updateParam('roughness', v)}
                      />
                      <GlassSlider
                        label="Dew Sheen"
                        value={params.metalness}
                        min={0}
                        max={0.35}
                        step={0.01}
                        onChange={(v) => updateParam('metalness', v)}
                      />
                      <GlassSlider
                        label="Normal"
                        value={params.normalStrength}
                        min={0}
                        max={2.0}
                        step={0.05}
                        onChange={(v) => updateParam('normalStrength', v)}
                      />
                      <GlassSlider
                        label="SSS Glow"
                        value={params.sssStrength}
                        min={0}
                        max={1.0}
                        step={0.02}
                        onChange={(v) => updateParam('sssStrength', v)}
                      />
                      <GlassSlider
                        label="Emissive"
                        value={params.emissiveStrength}
                        min={0}
                        max={2.0}
                        step={0.05}
                        onChange={(v) => updateParam('emissiveStrength', v)}
                      />
                      {params.emissiveStrength > 0 && (
                        <GlassColor
                          label="Glow Color"
                          value={params.emissiveColor}
                          onChange={(v) => updateParam('emissiveColor', v)}
                        />
                      )}
                    </GlassSection>

                    <GlassSection
                      title="Custom Textures"
                      icon={<ImageSquare size={14} weight="duotone" />}
                    >
                      <button
                        type="button"
                        className="glass-action-btn primary"
                        onClick={() => setTexLibOpen(true)}
                      >
                        <ImagesSquare size={15} weight="duotone" />
                        Premade Texture Library
                      </button>

                      {/* Albedo / Diffuse Map */}
                      <div className="tex-slot-row">
                        <div
                          className="tex-thumb"
                          style={
                            params.customAlbedoUrl
                              ? { backgroundImage: `url(${params.customAlbedoUrl})` }
                              : undefined
                          }
                        >
                          {!params.customAlbedoUrl && <ImageSquare size={14} weight="duotone" />}
                        </div>
                        <div className="tex-slot-meta">
                          <span className="tex-slot-name">Albedo / Leaf</span>
                          <span className="tex-slot-status">
                            {params.customAlbedoUrl ? 'Custom image active' : 'Procedural'}
                          </span>
                        </div>
                        <div className="tex-slot-actions">
                          <button
                            type="button"
                            className="tex-mini-btn"
                            onClick={() => albedoInputRef.current?.click()}
                          >
                            <UploadSimple size={12} weight="duotone" />
                            Load
                          </button>
                          {params.customAlbedoUrl && (
                            <button
                              type="button"
                              className="tex-mini-btn danger"
                              onClick={() => updateParam('customAlbedoUrl', null)}
                              title="Reset to Procedural"
                            >
                              <Trash size={12} weight="duotone" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Normal Map */}
                      <div className="tex-slot-row">
                        <div
                          className="tex-thumb"
                          style={
                            params.customNormalUrl
                              ? { backgroundImage: `url(${params.customNormalUrl})` }
                              : undefined
                          }
                        >
                          {!params.customNormalUrl && <ImageSquare size={14} weight="duotone" />}
                        </div>
                        <div className="tex-slot-meta">
                          <span className="tex-slot-name">Normal Map</span>
                          <span className="tex-slot-status">
                            {params.customNormalUrl ? 'Custom normal active' : 'Auto Sobel'}
                          </span>
                        </div>
                        <div className="tex-slot-actions">
                          <button
                            type="button"
                            className="tex-mini-btn"
                            onClick={() => normalInputRef.current?.click()}
                          >
                            <UploadSimple size={12} weight="duotone" />
                            Load
                          </button>
                          {params.customNormalUrl && (
                            <button
                              type="button"
                              className="tex-mini-btn danger"
                              onClick={() => updateParam('customNormalUrl', null)}
                              title="Reset to Auto Normal"
                            >
                              <Trash size={12} weight="duotone" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Roughness Map */}
                      <div className="tex-slot-row">
                        <div
                          className="tex-thumb"
                          style={
                            params.customRoughnessUrl
                              ? { backgroundImage: `url(${params.customRoughnessUrl})` }
                              : undefined
                          }
                        >
                          {!params.customRoughnessUrl && <ImageSquare size={14} weight="duotone" />}
                        </div>
                        <div className="tex-slot-meta">
                          <span className="tex-slot-name">Roughness</span>
                          <span className="tex-slot-status">
                            {params.customRoughnessUrl ? 'Custom roughness' : 'Procedural'}
                          </span>
                        </div>
                        <div className="tex-slot-actions">
                          <button
                            type="button"
                            className="tex-mini-btn"
                            onClick={() => roughnessInputRef.current?.click()}
                          >
                            <UploadSimple size={12} weight="duotone" />
                            Load
                          </button>
                          {params.customRoughnessUrl && (
                            <button
                              type="button"
                              className="tex-mini-btn danger"
                              onClick={() => updateParam('customRoughnessUrl', null)}
                              title="Reset to Procedural"
                            >
                              <Trash size={12} weight="duotone" />
                            </button>
                          )}
                        </div>
                      </div>

                      {params.customAlbedoUrl && (
                        <>
                          <GlassToggle
                            label="Tint Gradient"
                            checked={params.customTintWithGradient}
                            onChange={(v) => updateParam('customTintWithGradient', v)}
                          />
                          <GlassToggle
                            label="Alpha Cutout"
                            checked={params.customAlphaCutout}
                            onChange={(v) => updateParam('customAlphaCutout', v)}
                          />
                        </>
                      )}

                      <GlassSlider
                        label="UV Tile X"
                        value={params.uvRepeatX}
                        min={0.5}
                        max={4}
                        step={0.1}
                        onChange={(v) => updateParam('uvRepeatX', v)}
                      />
                      <GlassSlider
                        label="UV Tile Y"
                        value={params.uvRepeatY}
                        min={0.5}
                        max={4}
                        step={0.1}
                        onChange={(v) => updateParam('uvRepeatY', v)}
                      />

                      <input
                        ref={albedoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={handleLoadTexture('customAlbedoUrl', 'Albedo')}
                      />
                      <input
                        ref={normalInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={handleLoadTexture('customNormalUrl', 'Normal')}
                      />
                      <input
                        ref={roughnessInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        style={{ display: 'none' }}
                        onChange={handleLoadTexture('customRoughnessUrl', 'Roughness')}
                      />
                    </GlassSection>
                  </>
                )}

                {/* ==================== TAB: SCENE ==================== */}
                {activeTab === 'scene' && (
                  <>
                    <GlassSection title="Wind Simulation" icon={<Wind size={14} weight="duotone" />}>
                      <GlassToggle
                        label="Live Sway"
                        checked={sceneSettings.windEnabled}
                        onChange={(v) => updateScene('windEnabled', v)}
                      />
                      <GlassSlider
                        label="Strength"
                        value={sceneSettings.windStrength}
                        min={0}
                        max={1.5}
                        step={0.05}
                        onChange={(v) => updateScene('windStrength', v)}
                      />
                      <GlassSlider
                        label="Speed"
                        value={sceneSettings.windSpeed}
                        min={0.2}
                        max={3.5}
                        step={0.1}
                        onChange={(v) => updateScene('windSpeed', v)}
                      />
                    </GlassSection>

                    <GlassSection
                      title="Lighting & Ground"
                      icon={<SunHorizon size={14} weight="duotone" />}
                    >
                      <GlassSelectRow<LightingPreset>
                        label="Lighting"
                        value={sceneSettings.lighting}
                        options={[
                          { label: 'Studio Soft', value: 'studio' },
                          { label: 'Daylight', value: 'daylight' },
                          { label: 'Golden Hour', value: 'golden' },
                          { label: 'Twilight', value: 'twilight' },
                        ]}
                        onChange={(v) => updateScene('lighting', v)}
                      />
                      <GlassSlider
                        label="Sun Dir°"
                        value={sceneSettings.sunAzimuth}
                        min={0}
                        max={360}
                        step={5}
                        onChange={(v) => updateScene('sunAzimuth', v)}
                      />
                      <GlassSlider
                        label="Sun Elev°"
                        value={sceneSettings.sunElevation}
                        min={10}
                        max={85}
                        step={1}
                        onChange={(v) => updateScene('sunElevation', v)}
                      />
                      <GlassSlider
                        label="Exposure"
                        value={sceneSettings.exposure}
                        min={0.6}
                        max={1.8}
                        step={0.04}
                        onChange={(v) => updateScene('exposure', v)}
                      />
                      <GlassToggle
                        label="2K Shadows"
                        checked={sceneSettings.shadowsEnabled}
                        onChange={(v) => updateScene('shadowsEnabled', v)}
                      />
                      <GlassSelectRow<GroundStyle>
                        label="Ground"
                        value={sceneSettings.ground}
                        options={[
                          { label: 'Studio Grid', value: 'grid' },
                          { label: 'Rich Soil', value: 'soil' },
                          { label: 'Meadow Moss', value: 'meadow' },
                          { label: 'Pond Water', value: 'water' },
                          { label: 'Desert Sand', value: 'sand' },
                          { label: 'Forest Bark', value: 'bark' },
                          { label: 'Custom Image', value: 'custom' },
                          { label: 'None', value: 'none' },
                        ]}
                        onChange={(v) => updateScene('ground', v)}
                      />
                      {sceneSettings.ground !== 'none' && (
                        <>
                          <GlassSlider
                            label="Ground Tile"
                            value={sceneSettings.groundRepeat}
                            min={1}
                            max={12}
                            step={0.5}
                            onChange={(v) => updateScene('groundRepeat', v)}
                          />
                          <div className="tex-slot-row">
                            <div
                              className="tex-thumb"
                              style={
                                sceneSettings.customGroundUrl
                                  ? { backgroundImage: `url(${sceneSettings.customGroundUrl})` }
                                  : undefined
                              }
                            >
                              {!sceneSettings.customGroundUrl && (
                                <ImageSquare size={14} weight="duotone" />
                              )}
                            </div>
                            <div className="tex-slot-meta">
                              <span className="tex-slot-name">Ground Image</span>
                              <span className="tex-slot-status">
                                {sceneSettings.customGroundUrl ? 'Custom active' : 'Upload PNG/JPG'}
                              </span>
                            </div>
                            <div className="tex-slot-actions">
                              <button
                                type="button"
                                className="tex-mini-btn"
                                onClick={() => groundTexInputRef.current?.click()}
                              >
                                <UploadSimple size={12} weight="duotone" />
                                Load
                              </button>
                              {sceneSettings.customGroundUrl && (
                                <button
                                  type="button"
                                  className="tex-mini-btn danger"
                                  onClick={() =>
                                    setSceneSettings((prev) => ({
                                      ...prev,
                                      customGroundUrl: null,
                                      ground: 'grid',
                                    }))
                                  }
                                  title="Clear Ground Texture"
                                >
                                  <Trash size={12} weight="duotone" />
                                </button>
                              )}
                            </div>
                          </div>
                          <input
                            ref={groundTexInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            style={{ display: 'none' }}
                            onChange={handleLoadGroundTexture}
                          />
                        </>
                      )}
                    </GlassSection>

                    <GlassSection
                      title="Camera & Viewport"
                      icon={<VideoCamera size={14} weight="duotone" />}
                    >
                      <div className="ctrl-row">
                        <span className="ctrl-label">View</span>
                        <div className="glass-segmented" style={{ flex: 1 }}>
                          {(
                            [
                              ['threeQuarter', '3/4'],
                              ['front', 'Front'],
                              ['top', 'Top'],
                              ['low', 'Low'],
                            ] as Array<[CameraAngle, string]>
                          ).map(([angle, label]) => (
                            <button
                              key={angle}
                              type="button"
                              className="glass-seg-btn"
                              onClick={() => viewportRef.current?.setCameraAngle(angle)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <GlassToggle
                        label="Auto-Rotate"
                        checked={sceneSettings.autoRotate}
                        onChange={(v) => updateScene('autoRotate', v)}
                      />
                      {sceneSettings.autoRotate && (
                        <GlassSlider
                          label="Turn Speed"
                          value={sceneSettings.autoRotateSpeed}
                          min={0.2}
                          max={4.0}
                          step={0.1}
                          onChange={(v) => updateScene('autoRotateSpeed', v)}
                        />
                      )}
                      <GlassToggle
                        label="Wireframe"
                        checked={sceneSettings.wireframe}
                        onChange={(v) => updateScene('wireframe', v)}
                      />
                    </GlassSection>
                  </>
                )}

                {/* ==================== TAB: EXPORT ==================== */}
                {activeTab === 'export' && (
                  <>
                    <GlassSection title="3D Mesh Export" icon={<Cube size={14} weight="duotone" />}>
                      <div className="ctrl-row">
                        <span className="ctrl-label">Scale</span>
                        <div className="glass-segmented" style={{ flex: 1 }}>
                          {([0.1, 1, 10, 100] as ExportScale[]).map((sc) => (
                            <button
                              key={sc}
                              type="button"
                              className={`glass-seg-btn ${sceneSettings.exportScale === sc ? 'active' : ''}`}
                              onClick={() => updateScene('exportScale', sc)}
                            >
                              {sc}×
                            </button>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="glass-action-btn primary"
                        disabled={isExporting}
                        onClick={handleExportGLB}
                      >
                        <Cube size={15} weight="duotone" />
                        {isExporting ? 'Exporting...' : 'Export GLB (glTF 2.0)'}
                      </button>
                      <div className="btn-row-2">
                        <button
                          type="button"
                          className="glass-action-btn"
                          disabled={isExporting}
                          onClick={handleExportGLTF}
                        >
                          <FileCode size={14} weight="duotone" />
                          GLTF
                        </button>
                        <button
                          type="button"
                          className="glass-action-btn"
                          onClick={handleExportOBJ}
                        >
                          <FileCode size={14} weight="duotone" />
                          OBJ
                        </button>
                      </div>
                      <div className="btn-row-2">
                        <button
                          type="button"
                          className="glass-action-btn"
                          disabled={isExporting}
                          onClick={handleExportUSDZ}
                        >
                          <Cube size={14} weight="duotone" />
                          USDZ
                        </button>
                        <button
                          type="button"
                          className="glass-action-btn"
                          disabled={isExporting}
                          onClick={handleExportPLY}
                        >
                          <Polygon size={14} weight="duotone" />
                          PLY
                        </button>
                      </div>
                      <button
                        type="button"
                        className="glass-action-btn"
                        onClick={handleExportSTL}
                      >
                        <Cube size={14} weight="duotone" />
                        Export STL (3D Print)
                      </button>
                      <p className="hint-text">
                        1× = meters (Blender/Unity/Godot), 100× = cm (Unreal 5). Supports Ctrl+Z / Ctrl+Y undo.
                      </p>
                    </GlassSection>

                    <GlassSection title="Batch & Texture Packs" icon={<Package size={14} weight="duotone" />}>
                      <button
                        type="button"
                        className="glass-action-btn"
                        disabled={isExporting}
                        onClick={handleExportAllLods}
                      >
                        <Package size={15} weight="duotone" />
                        All LODs (Full + LOD1 + LOD2)
                      </button>
                      <button
                        type="button"
                        className="glass-action-btn"
                        disabled={isExporting}
                        onClick={handleExportSeedPack}
                      >
                        <Shuffle size={15} weight="duotone" />
                        4-Seed Variation Pack (.glb)
                      </button>
                      <button
                        type="button"
                        className="glass-action-btn"
                        disabled={isExporting}
                        onClick={handleExportTexturePack}
                      >
                        <ImageSquare size={15} weight="duotone" />
                        PBR Texture Pack ({params.textureResolution}px)
                      </button>
                    </GlassSection>

                    <GlassSection title="Render Snapshot" icon={<Camera size={14} weight="duotone" />}>
                      <GlassToggle
                        label="Transparent BG"
                        checked={sceneSettings.transparentBg}
                        onChange={(v) => updateScene('transparentBg', v)}
                      />
                      <button type="button" className="glass-action-btn" onClick={handleSnapshot}>
                        <Camera size={15} weight="duotone" />
                        Save PNG Snapshot
                      </button>
                    </GlassSection>

                    <GlassSection title="Preset JSON" icon={<FloppyDisk size={14} weight="duotone" />}>
                      <div className="btn-row-2">
                        <button type="button" className="glass-action-btn" onClick={handleSaveJSON}>
                          <FloppyDisk size={14} weight="duotone" />
                          Save
                        </button>
                        <button
                          type="button"
                          className="glass-action-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <FolderOpen size={14} weight="duotone" />
                          Load
                        </button>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json"
                        style={{ display: 'none' }}
                        onChange={handleLoadJSON}
                      />
                    </GlassSection>

                    <GlassSection
                      title="Engine Setup Guide"
                      icon={<BookOpenText size={14} weight="duotone" />}
                    >
                      <p className="hint-text">
                        Step-by-step instructions for Blender, Unity, Unreal Engine 5, Godot 4, and Three.js.
                      </p>
                      <button
                        type="button"
                        className="glass-action-btn"
                        onClick={() => setGuideOpen(true)}
                      >
                        <BookOpenText size={15} weight="duotone" />
                        Open Integration Guide
                      </button>
                    </GlassSection>
                  </>
                )}
              </div>
            </aside>
          )}
        </div>

        {/* Engine & App Setup Guide Modal */}
        <SetupGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

        {/* Premade CC0 Texture Library Modal (Poly Haven, ambientCG, Texturelabs) */}
        <TextureLibraryModal
          open={texLibOpen}
          onClose={() => setTexLibOpen(false)}
          onApply={handleApplyLibraryTexture}
        />
      </div>
    </IconContext.Provider>
  );
}
