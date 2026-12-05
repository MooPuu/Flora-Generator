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

type ProviderTab = 'polyhaven' | 'ambientcg' | 'texturelabs';
type LibraryQuality = '1k' | '2k' | '4k';

interface PolyHavenItem {
  id: string;
  name: string;
  thumb: string;
  tags: string[];
}

interface AmbientCGItem {
  id: string;
  name: string;
  thumb: string;
  url: string;
  downloads: Record<string, string>; // '1K-JPG' | '2K-JPG' | '4K-JPG'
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

const TEXTURELABS_CATEGORIES = [
  {
    name: 'Leaves & Foliage',
    desc: 'High-res organic leaves, fronds, petals, and botanical cutouts.',
    url: 'https://texturelabs.org/textures/nature/',
    tag: 'Nature',
  },
  {
    name: 'Bark & Wood',
    desc: 'Detailed tree bark, stems, moss-covered wood, and fibrous surfaces.',
    url: 'https://texturelabs.org/textures/wood/',
    tag: 'Stems',
  },
  {
    name: 'Soil & Moss Ground',
    desc: 'Earthy dirt, grass turf, and organic forest floor detail maps.',
    url: 'https://texturelabs.org/textures/ground/',
    tag: 'Ground',
  },
  {
    name: 'Organic & Surface Maps',
    desc: 'Micro-grain, veins, grunge, and specular roughness overlays.',
    url: 'https://texturelabs.org/textures/organic/',
    tag: 'Micro Detail',
  },
];

const BOTANICAL_KEYWORDS = [
  'grass',
  'leaf',
  'leaves',
  'moss',
  'foliage',
  'bark',
  'fern',
  'plant',
  'forest',
  'hedge',
  'vine',
  'meadow',
  'mud',
  'ground',
];

export const TextureLibraryModal: React.FC<TextureLibraryModalProps> = ({
  open,
  onClose,
  onApply,
}) => {
  const [provider, setProvider] = useState<ProviderTab>('polyhaven');
  const [quality, setQuality] = useState<LibraryQuality>('1k');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [polyItems, setPolyItems] = useState<PolyHavenItem[]>([]);
  const [acgItems, setAcgItems] = useState<AmbientCGItem[]>([]);

  // Fetch Poly Haven botanical textures once when opened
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
          const allTags = [...(meta.tags ?? []), ...(meta.categories ?? []), id.toLowerCase()];
          const isBotanical = allTags.some((t) =>
            BOTANICAL_KEYWORDS.some((kw) => t.toLowerCase().includes(kw))
          );
          if (isBotanical) {
            list.push({
              id,
              name: meta.name || id.replace(/_/g, ' '),
              thumb: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256`,
              tags: meta.tags ?? [],
            });
          }
        }
        setPolyItems(list.slice(0, 36));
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

  // Fetch ambientCG botanical textures when opened or search changes
  useEffect(() => {
    if (!open || provider !== 'ambientcg') return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const searchTerm = query.trim() || 'leaf';
    fetch(
      `https://ambientcg.com/api/v2/full_json?q=${encodeURIComponent(searchTerm)}&limit=18&include=previewData,downloadData`
    )
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load ambientCG catalog');
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        const found = Array.isArray(data.foundAssets) ? data.foundAssets : [];
        const mapped: AmbientCGItem[] = found.map((a: Record<string, unknown>) => {
          const id = String(a.assetId ?? '');
          const previewObj = (a.previewImage ?? {}) as Record<string, string>;
          const thumb =
            previewObj['256-PNG'] ||
            previewObj['256-JPG-242424'] ||
            `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-PNG/${id}.png`;

          const downloads: Record<string, string> = {};
          const dlFolders = a.downloadFolders as
            | {
                default?: {
                  downloadFiletypeCategories?: {
                    zip?: { downloads?: Array<{ attribute?: string; downloadLink?: string }> };
                  };
                };
              }
            | undefined;
          const zipList = dlFolders?.default?.downloadFiletypeCategories?.zip?.downloads ?? [];
          for (const d of zipList) {
            if (d.attribute && d.downloadLink) {
              downloads[d.attribute] = d.downloadLink;
            }
          }

          return {
            id,
            name: String(a.displayName ?? id),
            thumb,
            url: `https://ambientcg.com/view?id=${id}`,
            downloads,
          };
        });
        setAcgItems(mapped);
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
  }, [open, provider, query]);

  const filteredPoly = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return polyItems;
    return polyItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [polyItems, query]);

  const handleApplyPolyHaven = async (item: PolyHavenItem) => {
    setApplyingId(item.id);
    setError(null);
    try {
      const res = await fetch(`https://api.polyhaven.com/files/${item.id}`);
      if (!res.ok) throw new Error('Could not fetch texture map URLs');
      const files = await res.json();

      const pickMap = (node: Record<string, { jpg?: { url?: string }; png?: { url?: string } }> | undefined) => {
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

  const handleApplyAmbientCGPreview = (item: AmbientCGItem) => {
    onApply({
      albedoUrl: item.thumb,
      normalUrl: null,
      roughnessUrl: null,
      label: `ambientCG · ${item.name}`,
    });
    onClose();
  };

  if (!open) return null;

  const acgQualityKey = `${quality.toUpperCase()}-JPG`;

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
              <div className="modal-title">Premade CC0 Texture Library</div>
              <div className="modal-sub">
                Live textures from Poly Haven, ambientCG &amp; Texturelabs with selectable resolution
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
              className={`glass-seg-btn ${provider === 'polyhaven' ? 'active' : ''}`}
              onClick={() => setProvider('polyhaven')}
            >
              Poly Haven
            </button>
            <button
              type="button"
              className={`glass-seg-btn ${provider === 'ambientcg' ? 'active' : ''}`}
              onClick={() => setProvider('ambientcg')}
            >
              ambientCG
            </button>
            <button
              type="button"
              className={`glass-seg-btn ${provider === 'texturelabs' ? 'active' : ''}`}
              onClick={() => setProvider('texturelabs')}
            >
              Texturelabs
            </button>
          </div>

          {provider !== 'texturelabs' && (
            <div className="glass-segmented" aria-label="Texture Download Quality">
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

        {provider !== 'texturelabs' && (
          <div className="tex-lib-search-wrap">
            <MagnifyingGlass size={14} weight="duotone" className="tex-lib-search-icon" />
            <input
              type="text"
              className="tex-lib-search"
              placeholder={
                provider === 'polyhaven'
                  ? 'Filter Poly Haven textures (grass, moss, leaves, bark)...'
                  : 'Search ambientCG (leaf, grass, moss, bark, foliage)...'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}

        <div className="modal-body">
          {error && <div className="tex-lib-error">{error}</div>}

          {loading && <div className="tex-lib-loading">Loading CC0 textures...</div>}

          {/* POLY HAVEN GRID */}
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

          {/* AMBIENTCG GRID */}
          {provider === 'ambientcg' && !loading && (
            <div className="tex-lib-grid">
              {acgItems.map((item) => {
                const zipLink =
                  item.downloads[acgQualityKey] ||
                  item.downloads['1K-JPG'] ||
                  item.downloads['2K-JPG'] ||
                  item.url;
                return (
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
                          onClick={() => handleApplyAmbientCGPreview(item)}
                        >
                          <Sparkle size={12} weight="duotone" />
                          Apply
                        </button>
                        <a
                          className="glass-action-btn"
                          style={{ padding: '5px 6px', fontSize: '10px', textDecoration: 'none' }}
                          href={zipLink}
                          target="_blank"
                          rel="noreferrer"
                          title={`Download ${acgQualityKey} PBR ZIP from ambientCG`}
                        >
                          <DownloadSimple size={12} weight="duotone" />
                          {quality.toUpperCase()}
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TEXTURELABS CURATED LINKS */}
          {provider === 'texturelabs' && (
            <>
              <p className="hint-text">
                Texturelabs provides free high-resolution botanical &amp; organic textures. Open a category below to download your preferred resolution, then drop or load the image in the <strong>Custom Textures</strong> slots in the Look tab.
              </p>
              <div className="tex-lib-tl-grid">
                {TEXTURELABS_CATEGORIES.map((cat) => (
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
