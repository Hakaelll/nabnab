import { fieldHue, fieldScenes, type FieldMix } from "./field-motion";

// Each side of the window has its own perspective, but shares the glyph field's
// clock. Interpolate the actual curves so no second set of lines fades through.
function heightAt(scene: number, x: number, z: number, t: number): number {
  const {sin, cos} = Math;
  switch (scene) {
    case fieldScenes.aurora:
    case fieldScenes.rain:
    case fieldScenes.tide:
      return .13 + .065 * z + .07 * sin(11 * x + z - t)
        + .055 * cos(23 * x + .8 * z + sin(t + 4 * x));
    case fieldScenes.rosettes:
    case fieldScenes.orbit:
    case fieldScenes.interference:
      return .10 + .14 * cos(7 * x - .5 * t) + .09 * sin(12 * x + z * 3.2 + t);
    case fieldScenes.mosaic:
    case fieldScenes.prism:
    case fieldScenes.fan:
      return .06 + .18 * Math.abs(sin(x * 5 + t * .6 + z * .7)) + .07 * z * cos(t - 6 * x);
    case fieldScenes.dunes:
    case fieldScenes.contours:
    case fieldScenes.constellation:
      return .14 + .09 * z + .07 * sin(x * 8 + z * 2 - t)
        + .035 * cos(x * 16 + z * 2 + t * .7) + .018 * sin(x * 28 - t);
    default:
      return .135 + .098 * sin(x * 6.4 - t + .7 * z)
        + .08 * z * cos(7 * x + t * .8) + .035 * cos(x * 12 + t - z);
  }
}

export function createStrands(field: HTMLCanvasElement) {
  const layer = document.createElement("canvas");
  layer.className = "field-strands";
  layer.setAttribute("aria-hidden", "true");
  const ctx = layer.getContext("2d");
  if (!ctx) return;
  field.after(layer);
  return {
    dispose() { layer.remove(); },
    draw(width: number, height: number, time: number, mix: FieldMix, fullColor: boolean) {
      // Cap the transparent layer independently of the high-DPI glyph atlas.
      const ratio = Math.min(1.5, window.devicePixelRatio, 2000 / width, 1300 / height);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (!w || !h) return;
      if (layer.width !== w || layer.height !== h) {
        layer.width = w;
        layer.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      const [from, to, blend] = mix;
      const samples = Math.ceil(w / 9);
      const hue = 360 * fieldHue(mix);
      const chroma = fullColor ? 88 : 49;
      for (let side = 0; side < 2; side++) {
        const t = time * .36 + side * 2.3;
        const light = ctx.createLinearGradient(0, 0, w, 0);
        for (let i = 0; i <= 8; i++) {
          const x = i / 8;
          const alpha = .52 + .42 * Math.sin(x * 10 - t * 1.7);
          const angle = hue + (fullColor ? x * 360 + time * 12 : x * 54 - 22) + side * 12;
          light.addColorStop(x, `hsla(${angle},${chroma}%,75%,${alpha})`);
        }
        ctx.strokeStyle = light;
        ctx.fillStyle = light;
        for (let row = 0; row <= 26; row++) {
          const z = row / 13 - 1;
          const front = .5 + .5 * Math.cos(t * 1.4 + z * 3);
          ctx.globalAlpha = .10 + .18 * front;
          ctx.lineWidth = ratio * (row % 7 ? .72 : 1.2);
          ctx.beginPath();
          for (let i = 0; i <= samples; i++) {
            const x = i / samples;
            let y = heightAt(from, x, z, t);
            if (blend) y += (heightAt(to, x, z, t) - y) * blend;
            const px = x * w, py = (side ? 1 - y : y) * h;
            ctx.lineTo(px, py);
            if (row % 4 === 0 && (i + row) % 7 === 0) {
              const size = ratio * (1.1 + front);
              ctx.globalAlpha = .32 + .38 * front;
              ctx.fillRect(px - size / 2, py - size / 2, size, size);
              ctx.globalAlpha = .10 + .18 * front;
            }
          }
          ctx.stroke();
        }
      }
    },
  };
}
