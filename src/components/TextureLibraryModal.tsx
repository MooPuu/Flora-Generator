import React, { useEffect, useMemo, useState } from 'react';
import {
  ImagesSquare,
  X,
  ArrowSquareOut,
  DownloadSimple,
  CheckCircle,
  MagnifyingGlass,
  Sparkle,
} from '@phosphor-icons/react';
import {
  AMBIENTCG_BOTANICAL_CATALOG,
  BotanicalTexCategory,
  TEXTURELABS_BOTANICAL_LINKS,
} from '../engine/textureCatalog';

type ProviderTab = 'polyhaven' | 'ambientcg' | 'texturelabs';
type LibraryQuality = '1k' | '2k' | '4k';

interface PolyHavenItem {
  id: string;
  name: string;
  thumb: string;
  tags: string[];
  category: Exclude<BotanicalTexCategory, 'all'>;
}

export interface AppliedTextureBundle {
  albedoUrl: string | null;
  normalUrl: string | null;
  roughnessUrl: string | null;
  label: string;
}

interface TextureLibraryModalProps {
  open: boolean;
  onClose: () => void;
  onApply: (bundle: AppliedTextureBundle) => void;
}

const CATEGORY_FILTERS: Array<{ id: BotanicalTexCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'leaves', label: 'Leaves' },
  { id: 'foliage', label: 'Foliage' },
  { id: 'grass', label: 'Grass' },
  { id: 'moss', label: 'Moss' },
  { id: 'bark', label: 'Bark' },
  { id: 'ground', label: 'Ground' },
];

function classifyPolyHaven(id: string, tags: string[]): Exclude<BotanicalTexCategory, 'all'> | null {
  const hay = `${id} ${tags.join(' ')}`.toLowerCase();
  if (hay.includes('leaf') || hay.includes('leaves') || hay.includes('fern') || hay.includes('petal')) return 'leaves';
  if (hay.includes('foliage') || hay.includes('hedge') || hay.includes('plant') || hay.includes('vine')) return 'foliage';
  if (hay.includes('grass') || hay.includes('lawn') || hay.includes('meadow') || hay.includes('straw') || hay.includes('reed')) return 'grass';
  if (hay.includes('moss') || hay.includes('lichen')) return 'moss';
  if (hay.includes('bark') || hay.includes('tree') || hay.includes('wood') || hay.includes('log')) return 'bark';
  if (hay.includes('forest') || hay.includes('soil') || hay.includes('mud') || hay.includes('dirt') || hay.includes('ground') || hay.includes('nature') || hay.includes('natural')) return 'ground';
  return null;
}

export const TextureLibraryModal: React.FC<TextureLibraryModalProps> = ({
  open,
  onClose,
  onApply,
}) => {
  const [provider, setProvider] = useState<ProviderTab>('ambientcg');
  const [quality, setQuality] = useState<LibraryQuality>('1k');
  const [category, setCategory] = useState<BotanicalTexCategory>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [polyItems, setPolyItems] = useState<PolyHavenItem[]>([]);

  const handleSelectProvider = (next: ProviderTab) => {
    setError(null);
    setProvider(next);
  };

  // Fetch ALL relevant Poly Haven CC0 botanical & nature textures (uncapped!)
  useEffect(() => {
    if (!open || provider !== 'polyhaven' || polyItems.length > 0) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch('https://api.polyhaven.com/assets?t=textures')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load Poly Haven catalog');
        return r.json();
      })
      .then((data: Record<string, { name?: string; tags?: string[]; categories?: string[] }>) => {
        if (cancelled) return;
        const list: PolyHavenItem[] = [];
        for (const [id, meta] of Object.entries(data)) {
          const allTags = [...(meta.tags ?? []), ...(meta.categories ?? [])];
          const cat = classifyPolyHaven(id, allTags);
          if (cat) {
            list.push({
              id,
              name: meta.name || id.replace(/_/g, ' '),
              thumb: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256`,
              tags: allTags,
              category: cat,
            });
          }
        }
        // Prioritize leaves, foliage, grass, moss, bark before general ground
        const rank: Record<Exclude<BotanicalTexCategory, 'all'>, number> = {
          leaves: 0,
          foliage: 1,
          grass: 2,
          moss: 3,
          bark: 4,
          ground: 5,
        };
        list.sort((a, b) => rank[a.category] - rank[b.category] || a.name.localeCompare(b.name));
        setPolyItems(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Network error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, provider, polyItems.length]);

  const filteredPoly = useMemo(() => {
    const q = query.trim().toLowerCase();
    return polyItems.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [polyItems, query, category]);

  const filteredAcg = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AMBIENTCG_BOTANICAL_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.tags.includes(q)
      );
    }).map((item) => ({
      ...item,
      thumb: `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-PNG/${item.id}.png`,
      zipUrl: `https://ambientcg.com/get?file=${item.id}_${quality.toUpperCase()}-JPG.zip`,
    }));
  }, [query, category, quality]);

  const handleApplyPolyHaven = async (item: PolyHavenItem) => {
    setApplyingId(item.id);
    setError(null);
    try {
      const res = await fetch(`https://api.polyhaven.com/files/${item.id}`);
      if (!res.ok) throw new Error('Could not fetch texture map URLs');
      const files = await res.json();

      const pickMap = (
        node: Record<string, { jpg?: { url?: string }; png?: { url?: string } }> | undefined
      ) => {
        if (!node) return null;
        const qNode = node[quality] || node['2k'] || node['1k'];
        return qNode?.jpg?.url || qNode?.png?.url || null;
      };

      const albedoUrl = pickMap(files.Diffuse) || pickMap(files.col_1) || item.thumb;
      const normalUrl = pickMap(files.nor_gl) || pickMap(files.nor_dx);
      const roughnessUrl = pickMap(files.Rough);

      onApply({
        albedoUrl,
        normalUrl,
        roughnessUrl,
        label: `Poly Haven · ${item.name} (${quality.toUpperCase()})`,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply Poly Haven texture');
    } finally {
      setApplyingId(null);
    }
  };

  const handleApplyAmbientCG = (item: (typeof filteredAcg)[number]) => {
    onApply({
      albedoUrl: item.thumb,
      normalUrl: null,
      roughnessUrl: null,
      label: `ambientCG · ${item.name}`,
    });
    onClose();
  };

  if (!open) return null;

  const activeCount =
    provider === 'ambientcg'
      ? filteredAcg.length
      : provider === 'polyhaven'
        ? filteredPoly.length
        : TEXTURELABS_BOTANICAL_LINKS.length;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Premade CC0 Texture Library"
    >
      <div className="modal-card tex-lib-modal liquid-glass" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="brand-icon">
              <ImagesSquare size={16} weight="duotone" />
            </div>
            <div>
              <div className="modal-title">Premade CC0 Texture Library ({activeCount})</div>
              <div className="modal-sub">
                Botanical leaves, grass, moss, bark &amp; soil from ambientCG, Poly Haven &amp; Texturelabs
              </div>
            </div>
          </div>
          <button type="button" className="icon-pill-btn" onClick={onClose} aria-label="Close library">
            <X size={15} weight="duotone" />
          </button>
        </div>

        {/* Provider Tabs + Quality Selector */}
        <div className="tex-lib-toolbar">
          <div className="glass-segmented" style={{ flex: 1 }}>
            <button
              type="button"
              className={`glass-seg-btn ${provider === 'ambientcg' ? 'active' : ''}`}
              onClick={() => handleSelectProvider('ambientcg')}
            >
              ambientCG ({AMBIENTCG_BOTANICAL_CATALOG.length})
            </button>
            <button
              type="button"
              className={`glass-seg-btn ${provider === 'polyhaven' ? 'active' : ''}`}
              onClick={() => handleSelectProvider('polyhaven')}
            >
              Poly Haven{polyItems.length > 0 ? ` (${polyItems.length})` : ''}
            </button>
            <button
              type="button"
              className={`glass-seg-btn ${provider === 'texturelabs' ? 'active' : ''}`}
              onClick={() => handleSelectProvider('texturelabs')}
            >
              Texturelabs
            </button>
          </div>

          {provider !== 'texturelabs' && (
            <div className="glass-segmented" aria-label="Texture Quality">
              {(['1k', '2k', '4k'] as LibraryQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`glass-seg-btn ${quality === q ? 'active' : ''}`}
                  onClick={() => setQuality(q)}
                >
                  {q.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category Filter Pills + Search */}
        {provider !== 'texturelabs' && (
          <>
            <div className="tex-lib-cats">
              {CATEGORY_FILTERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`tex-cat-pill ${category === c.id ? 'active' : ''}`}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="tex-lib-search-wrap">
              <MagnifyingGlass size={14} weight="duotone" className="tex-lib-search-icon" />
              <input
                type="text"
                className="tex-lib-search"
                placeholder="Search leaves, ivy, fern, grass, moss, bark, autumn, pine..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="modal-body">
          {error && <div className="tex-lib-error">{error}</div>}
          {loading && <div className="tex-lib-loading">Loading live CC0 textures...</div>}

          {/* AMBIENTCG GRID (78 verified botanical CC0 textures) */}
          {provider === 'ambientcg' && (
            <div className="tex-lib-grid">
              {filteredAcg.map((item) => (
                <div key={item.id} className="tex-lib-card">
                  <div
                    className="tex-lib-card-img"
                    style={{ backgroundImage: `url(${item.thumb})` }}
                  />
                  <div className="tex-lib-card-body">
                    <div className="tex-lib-card-title" title={item.name}>
                      {item.name}
                    </div>
                    <div className="btn-row-2">
                      <button
                        type="button"
                        className="glass-action-btn primary"
                        style={{ padding: '5px 6px', fontSize: '10px' }}
                        onClick={() => handleApplyAmbientCG(item)}
                      >
                        <Sparkle size={12} weight="duotone" />
                        Apply
                      </button>
                      <a
                        className="glass-action-btn"
                        style={{ padding: '5px 6px', fontSize: '10px', textDecoration: 'none' }}
                        href={item.zipUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={`Download ${quality.toUpperCase()} PBR ZIP from ambientCG`}
                      >
                        <DownloadSimple size={12} weight="duotone" />
                        {quality.toUpperCase()}
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* POLY HAVEN GRID (All live CC0 botanical & nature textures) */}
          {provider === 'polyhaven' && !loading && (
            <div className="tex-lib-grid">
              {filteredPoly.map((item) => (
                <div key={item.id} className="tex-lib-card">
                  <div
                    className="tex-lib-card-img"
                    style={{ backgroundImage: `url(${item.thumb})` }}
                  />
                  <div className="tex-lib-card-body">
                    <div className="tex-lib-card-title" title={item.name}>
                      {item.name}
                    </div>
                    <button
                      type="button"
                      className="glass-action-btn primary"
                      style={{ padding: '5px 8px', fontSize: '10.5px' }}
                      disabled={applyingId === item.id}
                      onClick={() => handleApplyPolyHaven(item)}
                    >
                      <CheckCircle size={13} weight="duotone" />
                      {applyingId === item.id ? 'Loading...' : `Apply ${quality.toUpperCase()} PBR`}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TEXTURELABS CURATED LINKS */}
          {provider === 'texturelabs' && (
            <>
              <p className="hint-text">
                Texturelabs provides free high-resolution botanical &amp; organic textures. Open a category below to download your preferred resolution, then load the image in the <strong>Custom Textures</strong> slots in the Look tab.
              </p>
              <div className="tex-lib-tl-grid">
                {TEXTURELABS_BOTANICAL_LINKS.map((cat) => (
                  <div key={cat.name} className="guide-step">
                    <div className="guide-step-head">
                      <span className="guide-badge">TL</span>
                      <span>{cat.name}</span>
                    </div>
                    <p>{cat.desc}</p>
                    <a
                      href={cat.url}
                      target="_blank"
                      rel="noreferrer"
                      className="glass-action-btn"
                      style={{ marginTop: 4, textDecoration: 'none' }}
                    >
                      <ArrowSquareOut size={14} weight="duotone" />
                      Browse {cat.tag} on Texturelabs
                    </a>
                  </div>
                ))}
              </div>
              <div className="btn-row-2">
                <a
                  href="https://polyhaven.com/textures"
                  target="_blank"
                  rel="noreferrer"
                  className="glass-action-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <ArrowSquareOut size={14} weight="duotone" />
                  polyhaven.com
                </a>
                <a
                  href="https://ambientcg.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="glass-action-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <ArrowSquareOut size={14} weight="duotone" />
                  ambientcg.com
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
