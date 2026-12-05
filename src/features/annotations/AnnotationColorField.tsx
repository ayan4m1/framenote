'use client';

import { useState } from 'react';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import styles from './annotations.module.css';

// HexColorInput also accepts #rgb; annotations store #rrggbb.
function toLongHex(hex: string) {
  return hex.length === 4
    ? `#${[...hex.slice(1)].map((c) => c + c).join('')}`
    : hex;
}

// Swatch that opens a picker for an annotation's color.
export function AnnotationColorField({
  value,
  onChange
}: {
  value: string;
  onChange(hex: string): void;
}) {
  const [open, setOpen] = useState(false);
  const change = (hex: string) => onChange(toLongHex(hex).toLowerCase());

  return (
    <div className={styles.colorField}>
      <label className={styles.inline}>
        <span>Color</span>
        <button
          type="button"
          className={styles.swatch}
          style={{ background: value }}
          aria-expanded={open}
          aria-label={`Color ${value}, click to change`}
          onClick={() => setOpen(!open)}
        />
        <code>{value}</code>
      </label>
      {open && (
        <>
          <HexColorPicker color={value} onChange={change} />
          <HexColorInput
            className={styles.hexInput}
            color={value}
            onChange={change}
            prefixed
            aria-label="Hex color"
          />
        </>
      )}
    </div>
  );
}
