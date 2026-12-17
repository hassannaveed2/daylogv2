import { useEffect, useState } from 'react';
import { Pipette } from 'lucide-react';
import { PROJECT_COLOR_PALETTE, VALIDATION_LIMITS } from '../types/daylog';

interface ProjectColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  size?: 'sm' | 'md';
  showHexInput?: boolean;
}

export function ProjectColorPicker({
  value,
  onChange,
  size = 'md',
  showHexInput = true,
}: ProjectColorPickerProps) {
  const [hexDraft, setHexDraft] = useState(value.toUpperCase());

  useEffect(() => {
    setHexDraft(value.toUpperCase());
  }, [value]);

  const isPreset = PROJECT_COLOR_PALETTE.some(
    (swatch) => swatch.hex.toLowerCase() === value.toLowerCase()
  );

  const circleSize = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';

  function handleHexDraftChange(raw: string) {
    let next = raw.trim().toUpperCase();
    if (next && !next.startsWith('#')) {
      next = `#${next}`;
    }
    setHexDraft(next.slice(0, 7));
    if (VALIDATION_LIMITS.COLOR_PATTERN.test(next)) {
      onChange(next);
    }
  }

  function handleHexBlur() {
    if (!VALIDATION_LIMITS.COLOR_PATTERN.test(hexDraft)) {
      setHexDraft(value.toUpperCase());
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {PROJECT_COLOR_PALETTE.map((swatch) => {
        const selected = swatch.hex.toLowerCase() === value.toLowerCase();
        return (
          <button
            key={swatch.hex}
            type="button"
            onClick={() => onChange(swatch.hex)}
            title={swatch.label}
            aria-label={swatch.label}
            className={`${circleSize} rounded-full cursor-pointer transition-transform ${
              selected
                ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#151B25] ring-[#12B76A] scale-105'
                : 'hover:scale-105'
            }`}
            style={{ backgroundColor: swatch.hex }}
          />
        );
      })}

      {/* Custom Native Color Picker Trigger */}
      <label
        title="Pick custom color"
        className={`relative ${circleSize} rounded-full cursor-pointer transition-transform flex items-center justify-center overflow-hidden ${
          !isPreset
            ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#151B25] ring-[#12B76A] scale-105'
            : 'border border-[#D0D7E2] dark:border-[#344156] hover:scale-105'
        }`}
        style={{
          background: !isPreset
            ? value
            : 'conic-gradient(from 90deg, #F04438, #F79009, #EAB308, #12B76A, #2E90FA, #5B52E5, #EC4899, #F04438)',
        }}
      >
        <input
          type="color"
          value={VALIDATION_LIMITS.COLOR_PATTERN.test(value) ? value : '#12B76A'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          aria-label="Choose custom color"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <Pipette
          className="w-3 h-3 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] pointer-events-none"
          aria-hidden="true"
        />
      </label>

      {showHexInput && (
        <div className="inline-flex items-center gap-1.5 ml-0.5 px-2.5 py-1 bg-[#F6F8FB] dark:bg-[#1E2633] border border-[#E8ECF2] dark:border-[#252E3D] rounded-full">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: value }}
            aria-hidden="true"
          />
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => handleHexDraftChange(e.target.value)}
            onBlur={handleHexBlur}
            maxLength={7}
            aria-label="Custom hex color code"
            placeholder="#12B76A"
            className="w-[62px] text-xs font-mono tabular-nums text-[#151923] dark:text-[#F1F5F9] bg-transparent focus:outline-none uppercase"
          />
        </div>
      )}
    </div>
  );
}
