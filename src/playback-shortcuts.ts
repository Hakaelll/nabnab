type PlaybackShortcut =
  | { kind: "toggle" | "mute" | "fullscreen" | "captions" }
  | { kind: "seek"; seconds: number }
  | { kind: "volume" | "track"; direction: -1 | 1 };

export function playbackShortcut(event: KeyboardEvent): PlaybackShortcut | null {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.shiftKey) return null;
  const target = event.target;
  const key = event.key.toLowerCase();
  if (!event.ctrlKey && target instanceof HTMLInputElement && !target.disabled && target.hasAttribute("data-playback-position")) {
    if (key === "arrowleft" || key === "arrowdown") return { kind: "seek", seconds: -5 };
    if (key === "arrowright" || key === "arrowup") return { kind: "seek", seconds: 5 };
  }
  if (target instanceof Element && target.closest("input, select, textarea, [contenteditable]:not([contenteditable='false'])")) return null;
  if (event.ctrlKey) {
    if (key === "arrowleft") return { kind: "track", direction: -1 };
    if (key === "arrowright") return { kind: "track", direction: 1 };
    return null;
  }
  if (key === " " && target instanceof Element && target.closest("button, [role='button']")) return null;
  switch (key) {
    case " ": case "k": return { kind: "toggle" };
    case "arrowleft": return { kind: "seek", seconds: -5 };
    case "arrowright": return { kind: "seek", seconds: 5 };
    case "j": return { kind: "seek", seconds: -10 };
    case "l": return { kind: "seek", seconds: 10 };
    case "arrowup": return { kind: "volume", direction: 1 };
    case "arrowdown": return { kind: "volume", direction: -1 };
    case "m": return { kind: "mute" };
    case "f": return { kind: "fullscreen" };
    case "c": return { kind: "captions" };
    default: return null;
  }
}
