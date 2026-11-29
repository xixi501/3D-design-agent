/** Crisp inline SVG icon primitives so UI chrome renders cleanly across all OS/fonts without emoji tofu boxes. */

export type UiIconName =
  | "shield"
  | "grid"
  | "columns"
  | "bamboo"
  | "sparkle"
  | "leaf"
  | "cake"
  | "camera"
  | "lock"
  | "sliders"
  | "blueprint"
  | "file"
  | "wand"
  | "palette"
  | "check"
  | "alert"
  | "cpu"
  | "receipt"
  | "bolt"
  | "chevronDown"
  | "cube"
  | "flask"
  | "cap"
  | "sun"
  | "moon"
  | "cutaway"
  | "rotateCcw"
  | "rotateCw"
  | "swap"
  | "focus"
  | "trash"
  | "panelLeft"
  | "panelRight";

const PATHS: Record<UiIconName, string> = {
  shield: '<path d="M12 2.5 4.5 5.6v5.2c0 4.9 3.2 9.1 7.5 10.7 4.3-1.6 7.5-5.8 7.5-10.7V5.6L12 2.5Z"/><path d="m9.2 12.1 2 2 3.8-4.1"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.4"/>',
  columns: '<path d="M3.5 9h17M5 9v10M10 9v10M14 9v10M19 9v10M3.5 19h17M4 9l8-5 8 5"/>',
  bamboo: '<path d="M12 21V3"/><path d="M12 8c2.4-2 5.2-2.2 6.5-1-1.2 1.8-3.6 2.7-6.5 2"/><path d="M12 14c-2.4-2-5.2-2.2-6.5-1 1.2 1.8 3.6 2.7 6.5 2"/><path d="M9.5 11.5h5M9.5 17h5"/>',
  sparkle: '<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3Z"/><path d="M18.5 3.5l.7 2 .8.3-1.2.4-.3 1.3-.5-1.3-1.3-.4 1.3-.4.5-1.9Z"/>',
  leaf: '<path d="M5 19c8 0 14-5.5 14-14-7.8 0-14 5.2-14 14Z"/><path d="M5 19l8.5-8.5"/>',
  cake: '<path d="M4.5 15.5h15v4a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5v-4Z"/><path d="M5.5 15.5c0-3 2.9-5.5 6.5-5.5s6.5 2.5 6.5 5.5"/><path d="M12 10V6.5"/><circle cx="12" cy="5" r="1.2"/>',
  camera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.4-2h4.8l1.4 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z"/><circle cx="12" cy="13" r="3.4"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="11" cy="17" r="2"/>',
  blueprint: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.6"/><path d="M3.5 11h8v8.5M11.5 4.5v4.5h9"/>',
  file: '<path d="M6.5 3.5h7.5l4.5 4.5v12.5a1.5 1.5 0 0 1-1.5 1.5h-10.5a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h5"/>',
  wand: '<path d="m4.5 19.5 11-11"/><path d="m14 5 1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1Z"/><path d="m18.5 12 .6 1.2 1.2.6-1.2.6-.6 1.2-.6-1.2-1.2-.6 1.2-.6.6-1.2Z"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17h1.4a2.1 2.1 0 0 0 1.5-3.6 1.7 1.7 0 0 1 1.2-2.9h1.4A3.5 3.5 0 0 0 21 10.5 7 7 0 0 0 12 3.5Z"/><circle cx="8.2" cy="10.2" r="1"/><circle cx="11.8" cy="7.8" r="1"/><circle cx="15.8" cy="9.8" r="1"/><circle cx="8.8" cy="14.6" r="1"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8.3 12.2 2.4 2.4 5-5.2"/>',
  alert: '<path d="M12 3.5 21 19.5H3L12 3.5Z"/><path d="M12 9.5v4.5M12 16.8h.01"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="1.6"/><path d="M9.5 3.5V7M14.5 3.5V7M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5"/>',
  receipt: '<path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5v-17Z"/><path d="M9 8.5h6M9 12h6M9 15.5h4"/>',
  bolt: '<path d="M13.2 2.5 5.5 13h5.5l-1.2 8.5L18.5 11H13l.2-8.5Z"/>',
  chevronDown: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>',
  flask: '<path d="M9.5 3.5h5M10.5 3.5v5.2l-5.3 8.8A2 2 0 0 0 6.9 20.5h10.2a2 2 0 0 0 1.7-3l-5.3-8.8V3.5"/><path d="M7.8 14.5h8.4"/>',
  cap: '<path d="M2.5 9.5 12 4.5l9.5 5L12 14.5 2.5 9.5Z"/><path d="M6 11.4v4.8c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
  moon: '<path d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11Z"/>',
  cutaway: '<path d="M3.5 10.5 12 5l8.5 5.5v8.5h-17v-8.5Z"/><path d="M3.5 14h17" stroke-dasharray="2.5 2"/>',
  rotateCcw: '<path d="M4.5 10a7.5 7.5 0 1 0 2-5.2L4 7.5"/><path d="M4 3.5v4h4"/>',
  rotateCw: '<path d="M19.5 10a7.5 7.5 0 1 1-2-5.2L20 7.5"/><path d="M20 3.5v4h-4"/>',
  swap: '<path d="M4 8h13m0 0-3-3m3 3-3 3M20 16H7m0 0 3-3m-3 3 3 3"/>',
  focus: '<circle cx="12" cy="12" r="3"/><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M7 6.5l.8 13a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4l.8-13"/>',
  panelLeft: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>',
  panelRight: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/>',
};

export function svgIcon(name: UiIconName, size = 14): string {
  return `<svg class="ui-ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}

export function styleIconName(styleId: string): UiIconName {
  switch (styleId) {
    case "european":
      return "columns";
    case "chinese":
      return "bamboo";
    case "modern":
      return "sparkle";
    case "japanese":
      return "leaf";
    case "cream":
      return "cake";
    case "aging_care":
      return "shield";
    default:
      return "palette";
  }
}

/** Strip leading raw Unicode emojis/symbols so API-provided labels never render tofu boxes on headless/Linux fonts. */
export function stripLeadingEmoji(label: string): string {
  return String(label || "")
    .replace(/^[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D\s]+/u, "")
    .trim();
}
