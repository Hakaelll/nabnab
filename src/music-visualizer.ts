import fragment from "./music-scenes.glsl?raw";
import type { PlaybackSignal } from "./playback-signal";

export const scenes = [
  ["ink", "Tinta", "Ink"], ["vortex", "Vórtice", "Vortex"], ["silk", "Seda", "Silk"],
  ["interference", "Interferencia", "Interference"], ["orbit", "Órbita", "Orbit"],
  ["prism", "Prisma", "Prism"], ["rain", "Lluvia", "Rain"], ["aurora", "Aurora", "Aurora"],
  ["moire", "Moiré", "Moiré"], ["phosphor", "Fósforo", "Phosphor"], ["cassette", "Casete", "Cassette"],
  ["nacre", "Nácar", "Nacre"], ["vector", "Vectorial", "Vector Tunnel"],
] as const;
export type Quality = "auto" | "high" | "low" | "off";

const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 point = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = point;
  gl_Position = vec4(2. * point - 1., 0., 1.);
}`;

const quiet: PlaybackSignal = { bass: 0, mids: 0, highs: 0, level: 0, attack: 0, stereo: 0, waveform: new Float32Array(48) };
const transitionSeconds = 3.6;

function programFor(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw Error("WebGL program unavailable");
  try {
    for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (!shader) throw Error("WebGL shader unavailable");
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw Error(message || "WebGL shader compilation failed");
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || "WebGL link failed");
    return program;
  } catch (error) { gl.deleteProgram(program); throw error; }
}

function renderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!context) throw Error("WebGL 2 unavailable");
  const gl = context;
  const program = programFor(gl);
  const location = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    size: location("size"), signal: location("signal"), dynamics: location("dynamics"), wave: location("wave[0]"),
    clock: location("clock"), drive: location("drive"), delta: location("delta"), blend: location("blend"), color: location("colorMode"),
    scene: location("scene"), previous: location("previous"), transitionFrame: location("transitionFrame"),
  };
  const textures = [gl.createTexture(), gl.createTexture()];
  const buffers = [gl.createFramebuffer(), gl.createFramebuffer()];
  let current = 0;
  let allocated = false;
  let transitionFrame: WebGLTexture | null = null;
  let capturedWidth = 0, capturedHeight = 0;

  function clear() {
    for (const buffer of buffers) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  function resize(width: number, height: number) {
    if (allocated && width === canvas.width && height === canvas.height) return;
    canvas.width = width; canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.uniform2f(uniforms.size, width, height);
    for (const [index, texture] of textures.entries()) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[index]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error("WebGL scene buffer incomplete");
    }
    allocated = true;
    clear();
  }

  function captureFrame() {
    if (!allocated) return;
    transitionFrame ??= gl.createTexture();
    if (!transitionFrame) return;
    const { width, height } = canvas;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, transitionFrame);
    if (width !== capturedWidth || height !== capturedHeight) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      capturedWidth = width;
      capturedHeight = height;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buffers[current]);
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
    gl.uniform1i(uniforms.transitionFrame, 1);
    gl.activeTexture(gl.TEXTURE0);
  }

  function discardFrame() {
    if (!transitionFrame) return;
    gl.deleteTexture(transitionFrame);
    gl.uniform1i(uniforms.transitionFrame, 0);
    transitionFrame = null;
    capturedWidth = capturedHeight = 0;
  }

  function draw(scene: number, previous: number, blend: number, color: boolean, intensity: number, clock: number, drive: number, dt: number, signal: PlaybackSignal) {
    if (blend === 1) discardFrame();
    const next = 1 - current;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[next]);
    gl.bindTexture(gl.TEXTURE_2D, textures[current]);
    gl.uniform4f(uniforms.signal, intensity * signal.bass, intensity * signal.mids, intensity * signal.highs, intensity * signal.level);
    gl.uniform2f(uniforms.dynamics, intensity * signal.attack, signal.stereo);
    gl.uniform1fv(uniforms.wave, signal.waveform);
    gl.uniform1f(uniforms.clock, clock);
    gl.uniform1f(uniforms.drive, drive);
    gl.uniform1f(uniforms.delta, dt);
    gl.uniform1f(uniforms.blend, blend);
    gl.uniform1f(uniforms.color, Number(color));
    gl.uniform1i(uniforms.scene, scene);
    gl.uniform1i(uniforms.previous, transitionFrame ? -1 : previous);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    current = next;
  }

  function release() {
    discardFrame();
    for (const texture of textures) gl.deleteTexture(texture);
    for (const buffer of buffers) gl.deleteFramebuffer(buffer);
    gl.deleteProgram(program);
  }

  return { resize, draw, clear, captureFrame, discardFrame, release };
}

export interface VisualSettings { scene: number; color: boolean; intensity: number; quality: Quality }

export function createMusicVisualizer(canvas: HTMLCanvasElement, read: (dt: number, playing: boolean) => PlaybackSignal | undefined,
  reducedMotion: () => boolean, failure: (failed: boolean) => void, tick: (seconds: number, attack: number) => void) {
  let surface: ReturnType<typeof renderer> | undefined;
  let frame = 0, last = 0, nextDue = 0, clock = 0, drive = 0, elapsed = transitionSeconds, tail = 0, previous = 0, slowFrames = 0;
  let active = false, playing = false, adaptive = false, windowVisible = true;
  let unavailable: "context-lost" | "render-failed" | null = null;
  let capturePending = false;
  let bounds = { width: 0, height: 0 };
  let settings: VisualSettings = { scene: 0, color: false, intensity: 0.78, quality: "auto" };
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const still = () => motion.matches || reducedMotion();

  function stop() { if (frame) cancelAnimationFrame(frame); frame = last = nextDue = 0; }

  function finishTransition() {
    capturePending = false;
    elapsed = transitionSeconds;
    surface?.discardFrame();
  }

  function schedule() {
    if (active && windowVisible && !unavailable && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function draw(now: number) {
    frame = 0;
    const staticFrame = still();
    const saving = settings.quality === "low" || settings.quality === "auto" && adaptive;
    const interval = 1000 / (saving ? 30 : 60);
    if (now + 2.5 < nextDue) { schedule(); return; }
    const delay = last ? now - last : interval;
    const dt = Math.min(0.1, delay / 1000);
    last = now;
    nextDue = Math.max(now + interval * .56, nextDue ? nextDue + interval : now + interval);
    if (playing && delay > 27) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 18) adaptive = true;

    try {
      surface ??= renderer(canvas);
      if (capturePending && !staticFrame) surface.captureFrame();
      capturePending = false;
      const maxWidth = staticFrame || saving ? 700 : settings.quality === "high" ? 1536 : 960;
      const maxHeight = staticFrame || saving ? 420 : settings.quality === "high" ? 864 : 540;
      const scale = Math.min(1, maxWidth / bounds.width, maxHeight / bounds.height);
      surface.resize(Math.max(2, Math.round(bounds.width * scale)), Math.max(2, Math.round(bounds.height * scale)));
      const input = staticFrame ? quiet : read(dt, playing) ?? quiet;
      clock += staticFrame ? 0 : dt * (playing ? .24 + .56 * input.level + .20 * input.mids : tail * .30);
      drive += staticFrame || !playing ? 0 : dt * settings.intensity * (.75 * input.level + 2.1 * input.bass);
      elapsed = Math.min(transitionSeconds, elapsed + dt);
      const progress = staticFrame ? 1 : elapsed / transitionSeconds;
      surface.draw(settings.scene, progress === 1 ? settings.scene : previous,
        progress * progress * (3 - 2 * progress), settings.color, settings.intensity, clock, drive, dt, input);
      failure(false);
      if (playing && !staticFrame) tick(delay / 1000, input.attack);
      tail = Math.max(0, tail - dt);
      if (!staticFrame && (playing || tail > 0)) schedule();
      else last = nextDue = 0;
    } catch {
      unavailable = "render-failed";
      stop();
      surface?.release();
      surface = undefined;
      finishTransition();
      failure(true);
    }
  }

  new ResizeObserver(entries => { bounds = entries[0].contentRect; schedule(); }).observe(canvas);
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault(); stop(); unavailable = "context-lost"; surface = undefined; finishTransition(); failure(true);
  });
  canvas.addEventListener("webglcontextrestored", () => { unavailable = null; schedule(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { stop(); finishTransition(); } else schedule(); });
  motion.addEventListener("change", schedule);

  return {
    update(next: VisualSettings) {
      if (next.scene !== settings.scene) {
        previous = settings.scene;
        if (playing && !still()) {
          capturePending = elapsed < transitionSeconds;
          elapsed = 0;
        } else finishTransition();
      }
      if (next.quality !== settings.quality) { slowFrames = 0; adaptive = false; nextDue = 0; }
      settings = { ...next };
      schedule();
    },
    show() {
      if (!active && unavailable === "render-failed") unavailable = null;
      active = true;
      schedule();
    },
    hide() { active = false; stop(); finishTransition(); },
    release() { active = false; stop(); finishTransition(); surface?.release(); surface = undefined; },
    visibility(visible: boolean) {
      if (visible === windowVisible) return;
      windowVisible = visible;
      if (visible) schedule(); else { stop(); finishTransition(); }
    },
    playing(next: boolean) {
      if (next === playing) return;
      playing = next;
      last = nextDue = 0;
      if (!next) { tail = 0.55; finishTransition(); }
      schedule();
    },
    reset() { finishTransition(); surface?.clear(); tail = 0; schedule(); },
  };
}
