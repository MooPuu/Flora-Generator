export type BotanicalTexCategory =
  | 'all'
  | 'leaves'
  | 'foliage'
  | 'grass'
  | 'moss'
  | 'bark'
  | 'ground';

export interface CuratedAmbientCGEntry {
  id: string;
  name: string;
  category: Exclude<BotanicalTexCategory, 'all'>;
  tags: string;
}

/**
 * Verified CC0 botanical, foliage, grass, moss, bark & forest-ground assets from ambientCG.com.
 * Uses direct CDN thumbnails + direct quality ZIP download URLs (1K/2K/4K) with zero CORS issues.
 */
export const AMBIENTCG_BOTANICAL_CATALOG: CuratedAmbientCGEntry[] = [
  // Leaves & Pinnae Sets (16)
  { id: 'LeafSet009', name: 'Green Leaf Set 009', category: 'leaves', tags: 'green leaf leaves tree nature' },
  { id: 'LeafSet010', name: 'Green Leaf Set 010', category: 'leaves', tags: 'green leaf leaves tree nature' },
  { id: 'LeafSet013', name: 'Forest Leaf Set 013', category: 'leaves', tags: 'brown green leaf leaves' },
  { id: 'LeafSet014', name: 'Spring Leaf Set 014', category: 'leaves', tags: 'green spring leaf leaves' },
  { id: 'LeafSet015', name: 'Autumn Leaf Set 015', category: 'leaves', tags: 'autumn fall leaf leaves' },
  { id: 'LeafSet017', name: 'Ivy Vine Leaves 017', category: 'leaves', tags: 'ivy vine leaf leaves climbing' },
  { id: 'LeafSet022', name: 'Lush Leaf Set 022', category: 'leaves', tags: 'green leaf leaves shrub' },
  { id: 'LeafSet023', name: 'Bright Leaf Set 023', category: 'leaves', tags: 'light green leaf leaves' },
  { id: 'LeafSet024', name: 'Tropical Leaf Set 024', category: 'leaves', tags: 'light green tropical leaf' },
  { id: 'LeafSet025', name: 'Garden Leaf Set 025', category: 'leaves', tags: 'garden bush leaf leaves' },
  { id: 'LeafSet026', name: 'Foliage Leaf Set 026', category: 'leaves', tags: 'foliage grass leaf vegetation' },
  { id: 'LeafSet027', name: 'Maple Autumn Set 027', category: 'leaves', tags: 'autumn maple orange fall leaf' },
  { id: 'LeafSet028', name: 'Red Autumn Set 028', category: 'leaves', tags: 'autumn red yellow fall leaf' },
  { id: 'LeafSet029', name: 'Emerald Ivy Set 029', category: 'leaves', tags: 'green ivy vine leaf' },
  { id: 'LeafSet030', name: 'Dried Fall Set 030', category: 'leaves', tags: 'dried autumn rustic brown leaf' },
  { id: 'PineNeedles001', name: 'Pine Needles 001', category: 'leaves', tags: 'pine needles conifer forest foliage' },

  // Foliage & Plant Atlases (8)
  { id: 'Foliage001', name: 'Wild Foliage 001', category: 'foliage', tags: 'foliage grass green nature' },
  { id: 'Foliage002', name: 'Meadow Foliage 002', category: 'foliage', tags: 'foliage grass weed wild' },
  { id: 'Foliage003', name: 'Field Plants 003', category: 'foliage', tags: 'foliage grass plants weeds' },
  { id: 'Foliage004', name: 'Wild Weeds 004', category: 'foliage', tags: 'foliage grass weeds' },
  { id: 'Foliage005', name: 'Green Shoots 005', category: 'foliage', tags: 'foliage grass green plant' },
  { id: 'Foliage006', name: 'Grass Strands 006', category: 'foliage', tags: 'atlas foliage grass strands blades' },
  { id: 'Foliage007', name: 'Garden Foliage 007', category: 'foliage', tags: 'foliage garden grass green' },
  { id: 'Foliage008', name: 'Lawn Blades 008', category: 'foliage', tags: 'blades foliage garden grass lawn' },

  // Grass & Turf (10)
  { id: 'Grass001', name: 'Dense Meadow Grass 001', category: 'grass', tags: 'dark dense fresh garden grass lawn' },
  { id: 'Grass002', name: 'Green Turf 002', category: 'grass', tags: 'grass green ground meadow' },
  { id: 'Grass003', name: 'Park Grass 003', category: 'grass', tags: 'grass green ground' },
  { id: 'Grass004', name: 'Lush Lawn Grass 004', category: 'grass', tags: 'dense garden grass lush lawn' },
  { id: 'Grass005', name: 'Short Clean Grass 005', category: 'grass', tags: 'clean grass green lawn short' },
  { id: 'Grass006', name: 'Meadow Lawn 006', category: 'grass', tags: 'grass lawn field' },
  { id: 'Grass007', name: 'Mossy Wild Grass 007', category: 'grass', tags: 'grass lawn moss weeds' },
  { id: 'Grass008', name: 'Soft Grass 008', category: 'grass', tags: 'grass lawn green' },
  { id: 'GrassSubstance001', name: 'Procedural Grass 001', category: 'grass', tags: 'grass green ground substance' },
  { id: 'GrassSubstance002', name: 'Procedural Lawn 002', category: 'grass', tags: 'grass lawn substance' },

  // Moss (4)
  { id: 'Moss001', name: 'Forest Moss 001', category: 'moss', tags: 'ground moss mossy green' },
  { id: 'Moss002', name: 'Velvet Moss 002', category: 'moss', tags: 'green moss mossy woodland' },
  { id: 'Moss003', name: 'Damp Moss 003', category: 'moss', tags: 'green moss mossy damp' },
  { id: 'Moss004', name: 'Lush Moss 004', category: 'moss', tags: 'green moss mossy' },

  // Bark & Woody Stems (16)
  { id: 'Bark001', name: 'Forest Bark 001', category: 'bark', tags: 'bark forest tree wood stem' },
  { id: 'Bark002', name: 'Dark Smooth Bark 002', category: 'bark', tags: 'bark dark smooth tree wood' },
  { id: 'Bark003', name: 'Smooth Bark 003', category: 'bark', tags: 'bark dark smooth wood' },
  { id: 'Bark004', name: 'Light Bark 004', category: 'bark', tags: 'bark forest light smooth' },
  { id: 'Bark005', name: 'Pale Stem Bark 005', category: 'bark', tags: 'bark light smooth stem' },
  { id: 'Bark006', name: 'Dark Brown Bark 006', category: 'bark', tags: 'bark brown dark tree wood' },
  { id: 'Bark007', name: 'Rough Light Bark 007', category: 'bark', tags: 'bark brown light rough' },
  { id: 'Bark008', name: 'Mossy Bark 008', category: 'bark', tags: 'bark brown green moss tree' },
  { id: 'Bark009', name: 'Fine Bark 009', category: 'bark', tags: 'bark smooth twig stem' },
  { id: 'Bark010', name: 'Rough Moss Bark 010', category: 'bark', tags: 'bark brown green rough' },
  { id: 'Bark011', name: 'Lichen Moss Bark 011', category: 'bark', tags: 'bark green grey moss' },
  { id: 'Bark012', name: 'Oak Bark 012', category: 'bark', tags: 'bark brown oak tree' },
  { id: 'Bark013', name: 'Mossy Oak Bark 013', category: 'bark', tags: 'bark green mossy tree' },
  { id: 'Bark014', name: 'Fir Tree Bark 014', category: 'bark', tags: 'bark brown fir forest' },
  { id: 'Bark015', name: 'Layered Rustic Bark 015', category: 'bark', tags: 'bark beige layered natural rustic' },
  { id: 'Bark016', name: 'Mossy Woodland Bark 016', category: 'bark', tags: 'bark mossy forest' },

  // Forest Ground, Leaf Litter & Soil (24)
  { id: 'Ground003', name: 'Grass Dirt Ground 003', category: 'ground', tags: 'dirt grass green ground' },
  { id: 'Ground013', name: 'Meadow Earth 013', category: 'ground', tags: 'dirt grass green ground' },
  { id: 'Ground020', name: 'Forest Floor 020', category: 'ground', tags: 'dirt forest grass leaves' },
  { id: 'Ground023', name: 'Woodland Litter 023', category: 'ground', tags: 'brown dirt forest leaves sticks' },
  { id: 'Ground024', name: 'Mossy Mud Floor 024', category: 'ground', tags: 'dirt forest moss mud sticks' },
  { id: 'Ground030', name: 'Garden Path 030', category: 'ground', tags: 'dirt grass path pebbles' },
  { id: 'Ground037', name: 'Overgrown Forest 037', category: 'ground', tags: 'damp earth forest grass moss' },
  { id: 'Ground038', name: 'Twiggy Forest Floor 038', category: 'ground', tags: 'branches dirt forest leaves sticks' },
  { id: 'Ground040', name: 'Leafy Mud 040', category: 'ground', tags: 'brown dirt leaves mud' },
  { id: 'Ground041', name: 'Damp Soil Leaves 041', category: 'ground', tags: 'brown dirt leaves mud' },
  { id: 'Ground042', name: 'Dark Forest Soil 042', category: 'ground', tags: 'brown dirt leaves mud' },
  { id: 'Ground048', name: 'Rich Garden Soil 048', category: 'ground', tags: 'brown dirt ground soil' },
  { id: 'Ground053', name: 'Sandy Leaf Floor 053', category: 'ground', tags: 'forest ground leaves sand' },
  { id: 'Ground054', name: 'Wet Earth Soil 054', category: 'ground', tags: 'dirt ground mud sand' },
  { id: 'Ground068', name: 'Mossy Rocky Soil 068', category: 'ground', tags: 'dirt ground moss rock' },
  { id: 'Ground070', name: 'Autumn Root Floor 070', category: 'ground', tags: 'autumn brown fall forest leaves roots' },
  { id: 'Ground076', name: 'Tree Root Earth 076', category: 'ground', tags: 'forest ground leaves roots tree' },
  { id: 'Ground077', name: 'Pine Cone Litter 077', category: 'ground', tags: 'autumn cone fall forest pine leaves' },
  { id: 'Ground085', name: 'Rocky Forest Path 085', category: 'ground', tags: 'brown dirt forest rocky stones' },
  { id: 'Ground086', name: 'Woodland Trail 086', category: 'ground', tags: 'dirt forest path rocky' },
  { id: 'Ground103', name: 'Dark Loam Soil 103', category: 'ground', tags: 'brown dirt earth soil' },
  { id: 'Ground104', name: 'Crumbly Soil 104', category: 'ground', tags: 'beige crumbly dirt earth soil' },
  { id: 'Ground106', name: 'Riverbank Leaves 106', category: 'ground', tags: 'forest leaves mud riverbank soil' },
  { id: 'Gravel042', name: 'Leafy Shore Gravel 042', category: 'ground', tags: 'gravel leaves pebbles shore' },
];

export const TEXTURELABS_BOTANICAL_LINKS = [
  {
    name: 'Leaves & Foliage',
    desc: 'High-res organic leaves, fronds, petals, and botanical cutouts.',
    url: 'https://texturelabs.org/textures/nature/',
    tag: 'Nature',
  },
  {
    name: 'Grass & Turf',
    desc: 'Seamless meadow grass, wild weeds, and dry prairie textures.',
    url: 'https://texturelabs.org/textures/nature/?q=grass',
    tag: 'Grass',
  },
  {
    name: 'Bark & Woody Stems',
    desc: 'Detailed tree bark, twigs, moss-covered wood, and fibrous surfaces.',
    url: 'https://texturelabs.org/textures/wood/',
    tag: 'Bark',
  },
  {
    name: 'Soil, Moss & Ground',
    desc: 'Earthy dirt, damp moss, leaf litter, and organic forest floor maps.',
    url: 'https://texturelabs.org/textures/ground/',
    tag: 'Ground',
  },
  {
    name: 'Organic Micro-Grain',
    desc: 'Fine cellular veins, waxy cuticles, and subtle specular roughness overlays.',
    url: 'https://texturelabs.org/textures/organic/',
    tag: 'Organic',
  },
  {
    name: 'Botanical Masks & Grunge',
    desc: 'Alpha masks, organic wear, and color variation maps for foliage shaders.',
    url: 'https://texturelabs.org/textures/grunge/',
    tag: 'Masks',
  },
];
