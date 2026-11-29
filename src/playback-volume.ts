import type { PlaybackPreferences } from "./playback-preferences";

export function syncPlaybackVolume(input: HTMLInputElement, sound: Pick<PlaybackPreferences, "volume" | "muted">): void {
  const value = sound.muted ? 0 : sound.volume;
  if (Number(input.value) !== value) input.value = String(value);
  const percent = `${Math.round(value * 100)}%`;
  if (input.getAttribute("aria-valuetext") !== percent) {
    input.setAttribute("aria-valuetext", percent);
    input.style.setProperty("--volume-level", percent);
  }
}
