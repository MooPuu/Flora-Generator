export type PlantArchetype =
  | 'grass'
  | 'fern'
  | 'broadleaf'
  | 'succulent'
  | 'bush'
  | 'reed'
  | 'vine'
  | 'cactus'
  | 'moss'
  | 'aquatic'
  | 'mushroom'
  | 'palm'
  | 'berry'
  | 'bamboo';
export type PatchShape = 'clump' | 'circle' | 'square' | 'ring';
export type TextureStyle = 'smooth' | 'ribbed' | 'veined' | 'serrated' | 'bark' | 'moss';
export type TextureResolution = 256 | 512 | 1024 | 2048;
export type LightingPreset = 'studio' | 'daylight' | 'golden' | 'twilight';
export type GroundStyle = 'soil' | 'meadow' | 'water' | 'sand' | 'bark' | 'grid' | 'custom' | 'none';
export type ThemeMode = 'dark' | 'light';
export type LodLevel = 0 | 1 | 2;
export type CameraAngle = 'threeQuarter' | 'front' | 'top' | 'low';
export type ExportScale = 0.1 | 1 | 10 | 100;

export interface PlantParams {
  // Identity
  presetId: string;
  archetype: PlantArchetype;
  seed: number;

  // Distribution & Clump
  count: number;            // Number of blades / fronds / stems
  patchShape: PatchShape;
  spreadRadius: number;     // Horizontal spread radius
  clumpTightness: number;   // 0 = uniform, 1 = tight center bias
  height: number;           // Base height
  heightVariance: number;   // 0..0.8 random height variation
  growthStage: number;      // 0.25..1.4 overall maturity multiplier
  windLean: number;         // 0..1.2 permanent prevailing wind bend
  windLeanAngle: number;    // 0..360 degrees direction of permanent bend

  // Blade / Leaf Geometry
  width: number;            // Blade or leaf width
  taper: number;            // 0..1 tip tapering
  segments: number;         // Lengthwise subdivisions (3..12)
  droop: number;            // Gravity bend outward (0..2.2)
  curl: number;             // Extra tip curl (-1..1.5)
  twist: number;            // Axial twist along length (0..2)
  vFold: number;            // Midrib V-crease depth (0..1)
  tiltSpread: number;       // Outward splay angle (0.1..1.4)

  // Archetype-specific details
  leafPairs: number;        // For fern pinnae or shrub leaf clusters (3..16)
  leafSize: number;         // Relative leaf scale for fern/broadleaf (0.3..1.8)
  stemHeight: number;       // Bare petiole/stem ratio (0..0.75)

  // Flowers (optional blooms)
  flowersEnabled: boolean;
  flowerCount: number;
  flowerSize: number;
  flowerPetals: number;     // 4..12 petals per bloom
  flowerColor: string;
  flowerCenterColor: string;

  // Appearance & Material
  baseColor: string;
  midColor: string;
  tipColor: string;
  dryRatio: number;         // 0..1 fraction of dried/autumn blades
  dryColor: string;         // Color for dried/autumn blades
  snowAmount: number;       // 0..1 winter snow/frost dusting on upper tips
  emissiveColor: string;    // Bioluminescence / glow tint
  emissiveStrength: number; // 0..2.0 emissive intensity
  colorVariation: number;   // Per-blade HSL jitter (0..0.4)
  aoStrength: number;       // Root crown darkening (0..0.85)
  roughness: number;        // 0.15..0.95
  metalness: number;        // 0..0.35 subtle dew/waxy sheen
  textureStyle: TextureStyle;
  textureResolution: TextureResolution;
  normalStrength: number;   // 0..2.0
  sssStrength: number;      // 0..1.0
  stemColor: string;

  // Custom Textures (data URLs or null)
  customAlbedoUrl: string | null;
  customNormalUrl: string | null;
  customRoughnessUrl: string | null;
  customTintWithGradient: boolean;
  customAlphaCutout: boolean;
  uvRepeatX: number;
  uvRepeatY: number;
}

export interface SceneSettings {
  windEnabled: boolean;
  windStrength: number;
  windSpeed: number;
  autoRotate: boolean;
  autoRotateSpeed: number;
  wireframe: boolean;
  shadowsEnabled: boolean;
  lighting: LightingPreset;
  sunAzimuth: number;       // 0..360 deg
  sunElevation: number;     // 10..85 deg
  exposure: number;         // 0.6..1.8
  ground: GroundStyle;
  customGroundUrl: string | null;
  groundRepeat: number;     // 1..12 UV tile repeat
  transparentBg: boolean;
  exportScale: ExportScale;
}

export interface MeshStats {
  triangles: number;
  vertices: number;
  buildMs: number;
  drawCalls: number;
}

export type PresetCategory =
  | 'Grass'
  | 'Reeds & Grains'
  | 'Bamboo'
  | 'Ferns'
  | 'Palms & Cycads'
  | 'Broadleaf'
  | 'Bushes & Shrubs'
  | 'Berries & Fruits'
  | 'Vines'
  | 'Flowers'
  | 'Succulents'
  | 'Cacti'
  | 'Moss & Fungi'
  | 'Water & Aquatic'
  | 'Swamp & Wetland'
  | 'Crops & Herbs'
  | 'Winter & Alpine'
  | 'Sci-Fi & Alien';

export interface PlantPreset {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  params: PlantParams;
}
