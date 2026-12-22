import type { Axis, Pt } from './region';

/** One integral that gives the volume, written the way an AP textbook sets it up. */
export interface Setup {
  /** The variable of integration: x for slices along the x-axis, y along the y-axis. */
  by: Axis;
  from: number;
  to: number;
  fromTex: string;
  toTex: string;
  outer: (t: number) => number;
  outerTex: string;
  inner?: (t: number) => number;
  innerTex?: string;
  /** Said once under the integral, for solids that need it. */
  note?: string;
}

interface Base { id: string; name: string; tex: string }
export interface CurvePreset extends Base {
  kind: 'curve';
  f: (x: number) => number;
  domain: readonly [number, number];
  /** Keyed by the axis the region reaches across to, then the axis it turns around. */
  setups: Partial<Record<`${Axis}-${Axis}`, Setup>>;
}
export interface ShapePreset extends Base {
  kind: 'shape';
  outline: Pt[];
  setups: Record<Axis, Setup>;
}
export type Preset = CurvePreset | ShapePreset;

const sample = (f: (t: number) => Pt, count = 720) => Array.from({ length: count }, (_, index) => f(index / count));
const bothHalves = 'Both halves of the region sweep through the same space, so one half is enough.';

export const presets: Preset[] = [
  {
    id: 'parabola', name: 'Parabola', kind: 'curve', tex: 'y=x^2,\\ 0\\le x\\le 2', f: (x) => x * x, domain: [0, 2],
    setups: {
      'x-x': { by: 'x', from: 0, to: 2, fromTex: '0', toTex: '2', outer: (x) => x * x, outerTex: 'x^2' },
      'x-y': { by: 'y', from: 0, to: 4, fromTex: '0', toTex: '4', outer: () => 2, outerTex: '2', inner: Math.sqrt, innerTex: '\\sqrt{y}' },
      'y-y': { by: 'y', from: 0, to: 4, fromTex: '0', toTex: '4', outer: Math.sqrt, outerTex: '\\sqrt{y}' },
      'y-x': { by: 'x', from: 0, to: 2, fromTex: '0', toTex: '2', outer: () => 4, outerTex: '4', inner: (x) => x * x, innerTex: 'x^2' },
    },
  },
  {
    id: 'root', name: 'Square root', kind: 'curve', tex: 'y=\\sqrt{x},\\ 0\\le x\\le 4', f: Math.sqrt, domain: [0, 4],
    setups: {
      'x-x': { by: 'x', from: 0, to: 4, fromTex: '0', toTex: '4', outer: Math.sqrt, outerTex: '\\sqrt{x}' },
      'x-y': { by: 'y', from: 0, to: 2, fromTex: '0', toTex: '2', outer: () => 4, outerTex: '4', inner: (y) => y * y, innerTex: 'y^2' },
      'y-y': { by: 'y', from: 0, to: 2, fromTex: '0', toTex: '2', outer: (y) => y * y, outerTex: 'y^2' },
      'y-x': { by: 'x', from: 0, to: 4, fromTex: '0', toTex: '4', outer: () => 2, outerTex: '2', inner: Math.sqrt, innerTex: '\\sqrt{x}' },
    },
  },
  {
    id: 'line', name: 'Line', kind: 'curve', tex: 'y=\\tfrac{x}{2},\\ 0\\le x\\le 4', f: (x) => x / 2, domain: [0, 4],
    setups: {
      'x-x': { by: 'x', from: 0, to: 4, fromTex: '0', toTex: '4', outer: (x) => x / 2, outerTex: '\\tfrac{x}{2}', note: 'The solid is a cone.' },
      'x-y': { by: 'y', from: 0, to: 2, fromTex: '0', toTex: '2', outer: () => 4, outerTex: '4', inner: (y) => 2 * y, innerTex: '2y' },
      'y-y': { by: 'y', from: 0, to: 2, fromTex: '0', toTex: '2', outer: (y) => 2 * y, outerTex: '2y', note: 'The solid is a cone.' },
      'y-x': { by: 'x', from: 0, to: 4, fromTex: '0', toTex: '4', outer: () => 2, outerTex: '2', inner: (x) => x / 2, innerTex: '\\tfrac{x}{2}' },
    },
  },
  {
    id: 'semicircle', name: 'Semicircle', kind: 'curve', tex: 'y=\\sqrt{4-x^2}', f: (x) => Math.sqrt(Math.max(0, 4 - x * x)), domain: [-2, 2],
    setups: {
      'x-x': { by: 'x', from: -2, to: 2, fromTex: '-2', toTex: '2', outer: (x) => Math.sqrt(4 - x * x), outerTex: '\\sqrt{4-x^2}', note: 'The solid is a sphere of radius 2.' },
      'x-y': { by: 'y', from: 0, to: 2, fromTex: '0', toTex: '2', outer: (y) => Math.sqrt(4 - y * y), outerTex: '\\sqrt{4-y^2}', note: `${bothHalves} The solid is a hemisphere.` },
    },
  },
  {
    id: 'sine', name: 'Sine', kind: 'curve', tex: 'y=\\sin x,\\ 0\\le x\\le \\pi', f: Math.sin, domain: [0, Math.PI],
    setups: {
      'x-x': { by: 'x', from: 0, to: Math.PI, fromTex: '0', toTex: '\\pi', outer: Math.sin, outerTex: '\\sin x' },
      'x-y': { by: 'y', from: 0, to: 1, fromTex: '0', toTex: '1', outer: (y) => Math.PI - Math.asin(y), outerTex: '\\pi-\\arcsin y', inner: Math.asin, innerTex: '\\arcsin y' },
    },
  },
  {
    id: 'triangle', name: 'Triangle', kind: 'shape', tex: '(1,0),\\ (3,0),\\ (1,2)', outline: [[1, 0], [3, 0], [1, 2]],
    setups: {
      x: { by: 'x', from: 1, to: 3, fromTex: '1', toTex: '3', outer: (x) => 3 - x, outerTex: '3-x', note: 'The solid is a cone.' },
      y: { by: 'y', from: 0, to: 2, fromTex: '0', toTex: '2', outer: (y) => 3 - y, outerTex: '3-y', inner: () => 1, innerTex: '1' },
    },
  },
  {
    id: 'rectangle', name: 'Rectangle', kind: 'shape', tex: '1\\le x\\le 4,\\ 0\\le y\\le 1', outline: [[1, 0], [4, 0], [4, 1], [1, 1]],
    setups: {
      x: { by: 'x', from: 1, to: 4, fromTex: '1', toTex: '4', outer: () => 1, outerTex: '1', note: 'The solid is a cylinder.' },
      y: { by: 'y', from: 0, to: 1, fromTex: '0', toTex: '1', outer: () => 4, outerTex: '4', inner: () => 1, innerTex: '1' },
    },
  },
  {
    id: 'square', name: 'Square', kind: 'shape', tex: '1\\le x\\le 3,\\ 1\\le y\\le 3', outline: [[1, 1], [3, 1], [3, 3], [1, 3]],
    setups: {
      x: { by: 'x', from: 1, to: 3, fromTex: '1', toTex: '3', outer: () => 3, outerTex: '3', inner: () => 1, innerTex: '1' },
      y: { by: 'y', from: 1, to: 3, fromTex: '1', toTex: '3', outer: () => 3, outerTex: '3', inner: () => 1, innerTex: '1' },
    },
  },
  {
    id: 'circle', name: 'Circle', kind: 'shape', tex: '(x-3)^2+y^2=1', outline: sample((t) => [3 + Math.cos(t * 2 * Math.PI), Math.sin(t * 2 * Math.PI)]),
    setups: {
      x: { by: 'x', from: 2, to: 4, fromTex: '2', toTex: '4', outer: (x) => Math.sqrt(Math.max(0, 1 - (x - 3) ** 2)), outerTex: '\\sqrt{1-(x-3)^2}', note: `${bothHalves} The solid is a sphere of radius 1.` },
      y: {
        by: 'y', from: -1, to: 1, fromTex: '-1', toTex: '1',
        outer: (y) => 3 + Math.sqrt(Math.max(0, 1 - y * y)), outerTex: '3+\\sqrt{1-y^2}',
        inner: (y) => 3 - Math.sqrt(Math.max(0, 1 - y * y)), innerTex: '3-\\sqrt{1-y^2}', note: 'The solid is a torus, a donut shape.',
      },
    },
  },
];

/** The points of a curve preset, close enough that the solid looks smooth. */
export function presetGraph(preset: CurvePreset): Pt[] {
  const [a, b] = preset.domain;
  const count = 600;
  return Array.from({ length: count + 1 }, (_, index) => {
    // Bunch points near the ends, where curves like √x and the semicircle turn steep.
    const t = (1 - Math.cos(Math.PI * index / count)) / 2;
    const x = a + (b - a) * t;
    return [x, preset.f(x)];
  });
}

/** π∫(R² − r²) for a setup, by Simpson's rule. */
export function integrate(setup: Setup, steps = 20000) {
  const g = (t: number) => setup.outer(t) ** 2 - (setup.inner?.(t) ?? 0) ** 2;
  const h = (setup.to - setup.from) / steps;
  let sum = g(setup.from) + g(setup.to);
  for (let index = 1; index < steps; index++) sum += g(setup.from + index * h) * (index % 2 ? 4 : 2);
  return Math.PI * sum * h / 3;
}
