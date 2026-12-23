/** Every colour offered in the picker. The first eight are the original soft shades. */
export const COLOR_OPTIONS: { name: string; hex: string }[] = [
  { name: "Sage", hex: "#91A86B" },
  { name: "Steel blue", hex: "#6D9CC8" },
  { name: "Lavender", hex: "#A18BC4" },
  { name: "Sand", hex: "#C69A62" },
  { name: "Dusty rose", hex: "#C77F78" },
  { name: "Seafoam", hex: "#6EAAA0" },
  { name: "Olive", hex: "#B4A56B" },
  { name: "Slate", hex: "#8995A5" },
  { name: "Red", hex: "#EF4444" },
  { name: "Rose", hex: "#F43F5E" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Fuchsia", hex: "#D946EF" },
  { name: "Purple", hex: "#A855F7" },
  { name: "Violet", hex: "#8B5CF6" },
  { name: "Indigo", hex: "#6366F1" },
  { name: "Blue", hex: "#3B82F6" },
  { name: "Sky", hex: "#0EA5E9" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Teal", hex: "#14B8A6" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Green", hex: "#22C55E" },
  { name: "Lime", hex: "#84CC16" },
  { name: "Yellow", hex: "#EAB308" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Orange", hex: "#F97316" },
  { name: "Brown", hex: "#A16207" },
  { name: "Grey", hex: "#9CA3AF" },
  { name: "Light grey", hex: "#E5E7EB" }
];

export const PALETTE = COLOR_OPTIONS.map(option => option.hex);

/** The colour input only accepts #rrggbb, so anything else falls back to the first colour. */
export const asPickerValue = (value: string): string =>
  /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : PALETTE[0].toLowerCase();
