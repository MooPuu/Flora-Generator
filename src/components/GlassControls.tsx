import React, { useState } from 'react';
import { CaretRight } from '@phosphor-icons/react';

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

interface GlassSelectRowProps<T extends string> {
  label: string;
  value: T;
  options: Array<{ label: string; value: T }>;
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
      <select
        className="glass-select"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
