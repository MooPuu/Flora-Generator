import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CaretRight, CaretUpDown, Check } from '@phosphor-icons/react';

interface GlassSectionProps {
  title: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export const GlassSection: React.FC<GlassSectionProps> = ({
  title,
  icon,
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`glass-section ${open ? 'open' : ''}`}>
      <button type="button" className="glass-section-header" onClick={() => setOpen((o) => !o)}>
        <span className="glass-section-icon">{icon}</span>
        <span className="glass-section-title">{title}</span>
        <span className="glass-section-chevron">
          <CaretRight size={13} weight="duotone" />
        </span>
      </button>
      {open && <div className="glass-section-body">{children}</div>}
    </div>
  );
};

interface GlassSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}

function formatNum(v: number, step: number): string {
  if (step >= 1) return String(Math.round(v));
  const decimals = step.toString().split('.')[1]?.length ?? 2;
  return v.toFixed(Math.min(decimals, 3));
}

export const GlassSlider: React.FC<GlassSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
}) => {
  const pct = max === min ? 0 : Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div className="ctrl-row">
      <span className="ctrl-label">{label}</span>
      <div className="ctrl-slider-wrap">
        <input
          type="range"
          className="glass-range"
          min={min}
          max={max}
          step={step}
          value={value}
          style={{
            background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${pct}%, var(--slider-track) ${pct}%, var(--slider-track) 100%)`,
          }}
          onChange={(e) => onChange(parseFloat(e.target.value))}
        />
        <input
          type="number"
          className="ctrl-num"
          min={min}
          max={max}
          step={step}
          value={formatNum(value, step)}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            if (!Number.isNaN(parsed)) {
              onChange(Math.max(min, Math.min(max, parsed)));
            }
          }}
        />
      </div>
    </div>
  );
};

interface GlassToggleProps {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}

export const GlassToggle: React.FC<GlassToggleProps> = ({ label, checked, onChange }) => (
  <div className="ctrl-row">
    <span className="ctrl-label">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`glass-toggle ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="glass-toggle-knob" />
    </button>
  </div>
);

interface GlassColorProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export const GlassColor: React.FC<GlassColorProps> = ({ label, value, onChange }) => (
  <div className="ctrl-row">
    <span className="ctrl-label">{label}</span>
    <div className="color-swatch-row">
      <span className="color-hex">{value}</span>
      <label className="color-swatch-btn" style={{ backgroundColor: value }}>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  </div>
);

export interface DropdownOption<T extends string> {
  label: string;
  value: T;
  group?: string;
}

interface GlassDropdownProps<T extends string> {
  value: T;
  options: Array<DropdownOption<T>>;
  onChange: (v: T) => void;
  ariaLabel?: string;
  compact?: boolean;
}

/**
 * Custom ExodeUI-style Liquid Glass Popover Dropdown.
 * Renders its frosted menu via a portal so it floats cleanly above
 * scrollable inspector panels with specular rim highlights & auto-positioning.
 */
export function GlassDropdown<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  compact = false,
}: GlassDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number; maxH: number }>({
    top: 0,
    left: 0,
    width: 180,
    maxH: 260,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom - 14;
      const spaceAbove = rect.top - 14;
      const desiredH = Math.min(280, options.length * 30 + 36);
      const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
      const maxH = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));
      const top = openUp ? Math.max(10, rect.top - Math.min(desiredH, maxH) - 6) : rect.bottom + 6;
      const width = Math.max(rect.width, 168);
      const left = Math.min(window.innerWidth - width - 10, Math.max(10, rect.right - width));
      setMenuPos({ top, left, width, maxH });
    };

    updatePosition();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, options.length]);

  // Group options preserving order
  const grouped: Array<{ group: string | null; items: Array<DropdownOption<T>> }> = [];
  for (const opt of options) {
    const g = opt.group ?? null;
    const existing = grouped.find((x) => x.group === g);
    if (existing) existing.items.push(opt);
    else grouped.push({ group: g, items: [opt] });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`glass-dropdown-trigger ${open ? 'open' : ''} ${compact ? 'compact' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="glass-dropdown-val">{selected?.label ?? value}</span>
        <span className="glass-dropdown-caret">
          <CaretUpDown size={13} weight="duotone" />
        </span>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="glass-dropdown-menu liquid-glass"
            role="listbox"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxH,
            }}
          >
            {grouped.map((sec, sIdx) => (
              <div key={sec.group ?? `g-${sIdx}`} className="glass-dropdown-group">
                {sec.group && <div className="glass-dropdown-group-label">{sec.group}</div>}
                {sec.items.map((item) => {
                  const isActive = item.value === value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={`glass-dropdown-item ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        onChange(item.value);
                        setOpen(false);
                      }}
                    >
                      <span className="glass-dropdown-item-label">{item.label}</span>
                      {isActive && (
                        <span className="glass-dropdown-check">
                          <Check size={13} weight="bold" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}

interface GlassSelectRowProps<T extends string> {
  label: string;
  value: T;
  options: Array<DropdownOption<T>>;
  onChange: (v: T) => void;
}

export function GlassSelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: GlassSelectRowProps<T>) {
  return (
    <div className="ctrl-row">
      <span className="ctrl-label">{label}</span>
      <GlassDropdown value={value} options={options} onChange={onChange} ariaLabel={label} compact />
    </div>
  );
}
