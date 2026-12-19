export const fieldScenes = {
  current: 0, dipole: 21, halos: 18, aurora: 1, caustics: 22, rosettes: 13, ribbons: 11, ripples: 16, weave: 2,
  rain: 3, dunes: 4, clusters: 17, wakes: 20, contours: 5, orbit: 6, constellation: 7, spirals: 15,
  mosaic: 14, tide: 8, prism: 9, cells: 19, fan: 12, interference: 10,
} as const;
type FieldScene = typeof fieldScenes[keyof typeof fieldScenes];
export type FieldMix = readonly [from: FieldScene, to: FieldScene, blend: number];

const scenes = Object.values(fieldScenes);
const hold = 6;
const transition = 8;
const hues: Record<FieldScene, number> = {
  [fieldScenes.current]: .57, [fieldScenes.aurora]: .43, [fieldScenes.ribbons]: .72,
  [fieldScenes.weave]: .86, [fieldScenes.rain]: .59, [fieldScenes.dunes]: .085,
  [fieldScenes.contours]: .32, [fieldScenes.orbit]: .66, [fieldScenes.constellation]: .60,
  [fieldScenes.tide]: .47, [fieldScenes.prism]: .78, [fieldScenes.fan]: .97,
  [fieldScenes.interference]: .48, [fieldScenes.rosettes]: .13, [fieldScenes.mosaic]: .53,
  [fieldScenes.spirals]: .64, [fieldScenes.ripples]: .49, [fieldScenes.clusters]: .76,
  [fieldScenes.halos]: .08,
  [fieldScenes.cells]: .39, [fieldScenes.wakes]: .81,
  [fieldScenes.dipole]: .69, [fieldScenes.caustics]: .46,
};
export const fieldSweep = [.48, .30] as const;

export function fieldHue([from, to, blend]: FieldMix): number {
  const distance = hues[to] - hues[from];
  return hues[from] + (distance - Math.round(distance)) * blend;
}

export function fieldMix(seconds: number): FieldMix {
  const period = hold + transition;
  const index = Math.floor(seconds / period) % scenes.length;
  const position = Math.max(0, (seconds % period - hold) / transition);
  const blend = position ** 3 * (position * (position * 6 - 15) + 10);
  return [scenes[index], scenes[(index + 1) % scenes.length], blend];
}

export function fieldLocalBlend(x: number, y: number, from: FieldScene, blend: number): number {
  if (!blend) return 0;
  const phase = Math.max(-.45, Math.min(.45, (x - .5) * fieldSweep[0] + (y - .5) * fieldSweep[1]));
  const direction = from % 2 === 0 ? 1 : -1;
  return blend + direction * phase * 2 * blend * (1 - blend);
}

// Keep the spatial profiles in sync with the WebGL vertex shader.
function fieldProfile(scene: FieldScene, u: number, v: number, time: number): number {
  switch (scene) {
    case fieldScenes.current:
      return 0;
    case fieldScenes.dipole: {
      const x = u - .11 * Math.cos(time * .19);
      const y = v + .17 * x + .08 * Math.sin(time * .18);
      const angle = Math.atan2(.96 * y, x * x + y * y - .2304);
      const arcs = (.5 + .5 * Math.cos(angle * 10 - time * .48)) ** 5;
      const spread = Math.exp(-((Math.abs(x) - .46) ** 2) * 7 - y * y * 1.6);
      const shimmer = .58 + .42 * Math.cos(x * 9 - y * 4 + time * .33);
      return (.08 + 1.21 * arcs) * spread * shimmer;
    }
    case fieldScenes.caustics: {
      const x = u + .10 * Math.cos(v * 5 + time * .31);
      const y = v + .14 * Math.sin(u * 3 - time * .26);
      const first = Math.cos(13 * x + 17 * y + time * .61);
      const second = Math.cos(11 * x - 15 * y - time * .44);
      const ridge = Math.abs(first + second) - .28;
      const light = (.5 + .5 * Math.cos(6 * x + 4 * y - time * .37)) ** 3;
      return (Math.exp(-ridge * ridge * 88) + .28 * Math.exp(-ridge * ridge * 12)) * (.22 + .78 * light);
    }
    case fieldScenes.cells: {
      const x = u * 5 + .31 * Math.sin(v * 5 - time * .24);
      const y = v * 5 + .29 * Math.sin(u * 4 + time * .22);
      const border = Math.max(Math.cos(x * 6.28), Math.cos((.5 * x + .87 * y) * 6.28),
        Math.cos((.5 * x - .87 * y) * 6.28));
      const rim = Math.exp(-((border - .68) ** 2) * 42);
      const light = .12 + .88 * (.5 + .5 * Math.sin(u * 5.2 + v * 6.6 - time * .67)) ** 3;
      return rim * light;
    }
    case fieldScenes.wakes: {
      const x = u + .16 * Math.sin(time * .31 + v * 2.2);
      const bend = .27 * Math.sin(x * 2.7 + time * .18);
      const y = v - bend + x * .26;
      const crest = Math.exp(-((x + .52 - .22 * Math.sin(time * .27)) ** 2) * 3);
      const tail = Math.exp(-((x - .57 + .16 * Math.cos(time * .34)) ** 2) * 4);
      return crest * (Math.exp(-((y + .40) ** 2) * 220) + .58 * Math.exp(-((y + .24) ** 2) * 150))
        + .88 * tail * Math.exp(-((y - .47) ** 2) * 185);
    }
    case fieldScenes.spirals: {
      const x = u + .72, y = (v - .29) * 1.2;
      const radius = Math.hypot(x, y), angle = Math.atan2(y, x);
      const arm = (.5 + .5 * Math.cos(angle * 3 - radius * 10 + time * .47)) ** 3;
      return arm * Math.exp(-((radius - .58) ** 2) * 7) * (.5 + .5 * Math.sin(radius * 18 - time * .5) ** 2);
    }
    case fieldScenes.ripples: {
      const first = Math.hypot(u - .83, v + .48), second = Math.hypot(u + .80, v - .49);
      const ripple = (radius: number, phase: number) => (.5 + .5 * Math.cos(radius * 35 - time * .63 + phase)) ** 6
        * Math.exp(-((radius - .49) ** 2) * 8);
      return .85 * ripple(first, 0) + .71 * ripple(second, 2.4);
    }
    case fieldScenes.clusters: {
      const x = u * 5.3 + .24 * Math.sin(v * 7 + time * .34);
      const y = v * 5.8 + .29 * Math.sin(u * 5 - time * .30);
      const near = Math.cos(x * Math.PI) * Math.cos(y * Math.PI);
      return Math.max(0, near) ** 3 * (.52 + .48 * Math.sin(x * 1.1 + y * .7 + time * .55) ** 2);
    }
    case fieldScenes.halos: {
      const first = Math.hypot((u + .59) * .78, (v + .37) * 1.24);
      const second = Math.hypot((u - .64) * .90, (v - .35) * 1.20);
      const pulse = .07 * Math.sin(time * .57);
      return Math.exp(-((first - .44 - pulse) ** 2) * 155) * (.65 + .35 * Math.sin(u * 11 - v * 8 + time * .38))
        + .86 * Math.exp(-((second - .39 + pulse) ** 2) * 195) * (.64 + .36 * Math.cos(u * 8 + v * 9 - time * .43));
    }
    case fieldScenes.aurora: {
      const upper = v + .32 + .11 * Math.sin(u * 4.2 + time * .24) + .04 * Math.cos(u * 9 - time * .38);
      const lower = v - .40 + .10 * Math.sin(u * 3.5 - time * .21);
      const drapes = Math.exp(-upper * upper * 61) + .76 * Math.exp(-lower * lower * 82);
      const fold = .5 + .5 * Math.cos(u * 30 + v * 6 + 1.6 * Math.sin(u * 5 - time * .32));
      const glow = .68 + .32 * Math.sin(u * 4.6 - v * 2.1 + time * .51);
      return drapes * (.43 + .89 * fold ** 2) * glow;
    }
    case fieldScenes.rain: {
      const x = u - v * .42 + .04 * Math.sin(v * 5 - time * .21);
      const lane = (.5 + .5 * Math.cos(x * 48)) ** 4;
      const drop = .5 + .5 * Math.cos(v * 19 - time * 1.28 + 2.3 * Math.sin(x * 22));
      const streams = .49 + .51 * Math.cos(x * 8 + time * .28) ** 2;
      return lane * (.24 + 1.13 * drop ** 3) * streams;
    }
    case fieldScenes.ribbons: {
      const bend = .60 * u + .08 * Math.sin(u * 6 - time * .26);
      const phase = u * 6.4 - time * .52;
      const wave = .12 * Math.sin(phase);
      const a = v - bend - wave, b = v - bend + wave;
      const shimmer = .44 + .56 * (.5 + .5 * Math.cos(phase + v * 4));
      return (Math.exp(-a * a * 94) + .71 * Math.exp(-b * b * 117)) * shimmer;
    }
    case fieldScenes.fan: {
      const x = u + .86, y = v - .53;
      const radius = Math.hypot(x, y);
      const angle = Math.atan2(y, Math.max(.03, x));
      const ribs = (.5 + .5 * Math.cos(angle * 23 + radius * 3 + time * .38)) ** 4;
      const sweep = .46 + .54 * (.5 + .5 * Math.sin(time * .65 - radius * 10 + angle));
      return 1.25 * ribs * sweep * Math.exp(-((radius - .89) ** 2) * 3.1);
    }
    case fieldScenes.rosettes: {
      const leftX = u + .57, leftY = (v + .30) * 1.1;
      const rightX = u - .62, rightY = (v - .35) * 1.16;
      const left = Math.hypot(leftX, leftY) - .32 - .10 * Math.cos(5 * Math.atan2(leftY, leftX) + time * .29);
      const right = Math.hypot(rightX, rightY) - .29 - .08 * Math.cos(6 * Math.atan2(rightY, rightX) - time * .27);
      const etched = Math.exp(-left * left * 430) + .88 * Math.exp(-right * right * 390);
      const echo = Math.exp(-((left - .085) ** 2) * 290) + .78 * Math.exp(-((right - .075) ** 2) * 260);
      return etched + .4 * echo;
    }
    case fieldScenes.mosaic: {
      const x = (u * .89 + v * .64) * 4.9 + .16 * Math.sin(v * 4 + time * .24);
      const y = (-u * .59 + v * .98) * 4.9 + .14 * Math.sin(u * 3.7 - time * .22);
      const edge = Math.max(Math.abs(x - Math.floor(x + .5)), Math.abs(y - Math.floor(y + .5)));
      const rim = Math.exp(-((edge - .35) ** 2) * 320);
      const shimmer = .58 + .42 * Math.cos(x * 1.57 + y * 2.12 - time * .55);
      return rim * shimmer;
    }
    case fieldScenes.contours: {
      const x = u + .09 * Math.sin(v * 5 + time * .21);
      const upper = Math.exp(-((x + .53) ** 2 * 3.3 + (v + .35) ** 2 * 7));
      const lower = Math.exp(-((x - .58) ** 2 * 3.1 + (v - .34) ** 2 * 9));
      const relief = Math.max(upper, lower * .92);
      const contour = (.5 + .5 * Math.cos(relief * 32 - time * .53)) ** 4;
      return 1.62 * relief * (1 - .36 * relief) * (.07 + contour);
    }
    case fieldScenes.constellation: {
      const x = u + .10 * Math.sin(v * 4.8 - time * .24);
      const y = v + .08 * Math.cos(u * 4.3 + time * .21);
      const a = (.5 + .5 * Math.cos(x * 18 + y * 27 + time * .49)) ** 5;
      const b = (.5 + .5 * Math.cos(x * 18 - y * 27 - time * .38)) ** 5;
      const glimmer = .43 + .57 * (.5 + .5 * Math.sin(x * 8 - y * 5 + time * .63));
      return (.43 * Math.max(a, b) + .90 * a * b) * glimmer;
    }
    case fieldScenes.dunes: {
      const ridge = v + .15 * Math.sin(u * 3.4 - time * .26) + .064 * Math.sin(u * 7 + v * 1.8 + time * .17);
      const crest = (.5 + .5 * Math.cos(ridge * 31 + u * 3.2 + v * v * 2.1 - time * .58)) ** 4;
      const upper = v + .37 + .12 * Math.cos(u * 2.2 - time * .12);
      const lower = v - .38 + .15 * Math.sin(u * 2 + time * .13);
      return crest * (Math.exp(-lower * lower * 10) + .82 * Math.exp(-upper * upper * 14));
    }
    case fieldScenes.orbit: {
      const x = u + .08 * Math.sin(time * .19), y = v * 1.7;
      const radius = Math.hypot(x, y);
      const contour = .72 + .08 * Math.cos(time * .22 + x * 3);
      const arcs = .38 + .62 * (.5 + .5 * Math.sin(x * 5 - y * 3 + time * .43));
      return Math.exp(-((radius - contour) ** 2) * 13)
        * (.26 + .74 * (.5 + .5 * Math.cos(radius * 35 - time * .65)) ** 5) * arcs;
    }
    case fieldScenes.interference: {
      const left = Math.hypot(u + .61, (v + .34 + .09 * Math.sin(time * .16)) * 1.18);
      const right = Math.hypot(u - .59, (v - .31 + .08 * Math.cos(time * .19)) * 1.2);
      const front = (.5 + .5 * Math.cos(left * 24 - time * .81)) ** 4;
      const back = (.5 + .5 * Math.cos(right * 24 - time * .67 + 1.4)) ** 4;
      const reach = front * Math.exp(-left * left * 1.25) + back * Math.exp(-right * right * 1.25);
      return .69 * reach + .31 * front * back;
    }
    case fieldScenes.weave: {
      const a = Math.sin(u * 7.3 - v * 4.6 + time * .29);
      const b = Math.sin(u * 5.2 + v * 7.4 - time * .39);
      return (.5 + .5 * Math.cos((a + b) * 5.7)) ** 5
        * (.34 + .66 * (.5 + .5 * Math.sin(u * 2.9 + v * 5 + time * .26)));
    }
    case fieldScenes.prism: {
      const x = u + .91 + .11 * Math.sin(time * .19), y = v + .52;
      const distance = Math.hypot(x, y);
      const angle = Math.atan2(y, Math.max(.04, x));
      const spread = angle - .46 - .12 * Math.sin(time * .18);
      const ribs = (.5 + .5 * Math.cos(angle * 38 + .73 * Math.sin(distance * 8 - time * .45))) ** 3;
      const light = .65 + .35 * (.5 + .5 * Math.cos(distance * 18 - time * 1.05));
      return (.12 + .96 * ribs) * light * Math.exp(-spread * spread * 4 - (distance - .93) ** 2 * 1.2);
    }
    case fieldScenes.tide: {
      const first = u + .38 + Math.sin(v * 5 + time * .34) * .25;
      const second = u - .44 + Math.cos(v * 4 - time * .29) * .22;
      const bands = Math.exp(-first * first * 17) + Math.exp(-second * second * 19);
      return bands * (.29 + .71 * (.5 + .5 * Math.cos(v * 15 + u * 3 - time * .58)) ** 3);
    }
  }
}

export function fieldVariation(u: number, v: number, time: number, from: FieldScene, to: FieldScene, blend: number): number {
  const first = fieldProfile(from, u, v, time);
  return blend ? first * (1 - blend) + fieldProfile(to, u, v, time) * blend : first;
}
