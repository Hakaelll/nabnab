const maxFrameBytes = 48 * 1024;
const maxCachedFrames = 28;
const hoverDelay = 260;

export function createPlaybackPreview(command: <T>(name: string, args: Record<string, unknown>) => Promise<T>) {
  const cache = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request = "";
  let image: HTMLImageElement | null = null;
  let key = "";

  function leave() {
    clearTimeout(timer);
    if (request) void command("playback_preview_cancel", { request }).catch(() => {});
    request = "";
    key = "";
    if (image) { image.hidden = true; image.removeAttribute("src"); }
    image = null;
  }

  function hover(target: HTMLImageElement, id: string, seconds: number) {
    const time = Math.floor(seconds / 3) * 3;
    const next = `${id}:${time}`;
    if (key === next && image === target) return;
    leave();
    key = next;
    image = target;
    const cached = cache.get(key);
    if (cached) {
      cache.delete(key); cache.set(key, cached);
      target.src = cached; target.hidden = false;
      return;
    }
    function loadFrame(retry: boolean) {
      const token = crypto.randomUUID();
      request = token;
      void command<number[]>("playback_preview_frame", { id, time, request: token }).then(bytes => {
        if (request !== token || !target.isConnected || !Array.isArray(bytes) || !bytes.length || bytes.length > maxFrameBytes) return;
        const url = `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;
        if (cache.size >= maxCachedFrames) cache.delete(cache.keys().next().value ?? "");
        cache.set(next, url);
        target.src = url;
        target.hidden = false;
      }).catch((error: unknown) => {
        if (!retry && request === token && target.isConnected &&
            (error === "Frame preview timed out." || error === "Frame preview cancelled.")) {
          timer = setTimeout(() => loadFrame(true), hoverDelay);
        }
      })
        .finally(() => { if (request === token) request = ""; });
    }
    timer = setTimeout(() => loadFrame(false), hoverDelay);
  }

  return { hover, leave, clear() { leave(); cache.clear(); } };
}
