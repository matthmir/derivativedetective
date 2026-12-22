/**
 * Regions in the plane and the solids they make when they turn around an axis.
 * This is AP Calculus Unit 8, topics 8.9 (disc method) and 8.11 (washer method).
 */
export type Pt = readonly [x: number, y: number];
export type Axis = 'x' | 'y';

/** The drawing plane runs from -limit to limit on both axes. */
export const limit = 5;

/**
 * A region is one or more simple polygons, counterclockwise.
 * A curve's region has a piece on each side of the axis it reaches, split where the curve crosses it.
 */
export interface Region {
  pieces: Pt[][];
  /** Which axis the region reaches across to, for a curve. Null for a closed shape. */
  reaches: Axis | null;
}

const area = (polygon: readonly Pt[]) => polygon.reduce((sum, [x, y], index) => {
  const [nx, ny] = polygon[(index + 1) % polygon.length];
  return sum + x * ny - nx * y;
}, 0) / 2;

function counterclockwise(polygon: Pt[]) {
  return area(polygon) < 0 ? polygon.reverse() : polygon;
}

/** Along the axis, and away from it. */
const along = ([x, y]: Pt, axis: Axis) => axis === 'x' ? x : y;
const across = ([x, y]: Pt, axis: Axis) => axis === 'x' ? y : x;
const point = (t: number, s: number, axis: Axis): Pt => axis === 'x' ? [t, s] : [s, t];

// ---------------------------------------------------------------- from a drawing

/**
 * Read a stroke as the graph of a function, y = f(x), at evenly spaced x values.
 * A pen that goes back over a spot gives that spot one height, the middle one.
 */
export function strokeToGraph(stroke: readonly Pt[], spacing = .025): Pt[] | null {
  const xs = stroke.map(([x]) => x);
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  if (max - min < .6) return null;
  const count = Math.max(1, Math.round((max - min) / spacing));
  // A spacing that divides the width exactly, so both ends get a point.
  const step = (max - min) / count;
  const heights = Array.from({ length: count + 1 }, (): number[] => []);
  for (let index = 1; index < stroke.length; index++) {
    const [a, b] = stroke[index - 1][0] <= stroke[index][0] ? [stroke[index - 1], stroke[index]] : [stroke[index], stroke[index - 1]];
    for (let column = Math.ceil((a[0] - min) / step - 1e-9); column <= count; column++) {
      const x = min + column * step;
      if (x > b[0] + 1e-9) break;
      heights[column].push(b[0] === a[0] ? (a[1] + b[1]) / 2 : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
    }
  }
  const graph: Pt[] = [];
  heights.forEach((ys, column) => {
    if (!ys.length) return;
    ys.sort((a, b) => a - b);
    graph.push([min + column * step, ys[ys.length >> 1]]);
  });
  // Even out the shake of a hand without rounding off the shape.
  return graph.map(([x, y], index) => {
    const near = graph.slice(Math.max(0, index - 2), index + 3);
    return [x, index === 0 || index === graph.length - 1 ? y : near.reduce((sum, [, value]) => sum + value, 0) / near.length];
  });
}

/** True when a stroke ends near where it began, so it outlines a shape. */
export function isClosed(stroke: readonly Pt[]) {
  if (stroke.length < 8) return false;
  let length = 0;
  for (let index = 1; index < stroke.length; index++) length += Math.hypot(stroke[index][0] - stroke[index - 1][0], stroke[index][1] - stroke[index - 1][1]);
  const [first, last] = [stroke[0], stroke[stroke.length - 1]];
  return length > 2.5 && Math.hypot(first[0] - last[0], first[1] - last[1]) < Math.max(.45, length * .08);
}

/** Drop points that add almost nothing to the outline (Ramer–Douglas–Peucker). */
export function simplify(points: readonly Pt[], tolerance: number): Pt[] {
  if (points.length < 3) return [...points];
  const [a, b] = [points[0], points[points.length - 1]];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  let far = 0;
  let farthest = 0;
  points.forEach(([x, y], index) => {
    const distance = Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / length;
    if (distance > far) [far, farthest] = [distance, index];
  });
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, farthest + 1), tolerance).slice(0, -1), ...simplify(points.slice(farthest), tolerance)];
}

function crosses(a: Pt, b: Pt, c: Pt, d: Pt) {
  const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

export function selfCrossing(polygon: readonly Pt[]) {
  const count = polygon.length;
  for (let i = 0; i < count; i++) {
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      if (crosses(polygon[i], polygon[(i + 1) % count], polygon[j], polygon[(j + 1) % count])) return true;
    }
  }
  return false;
}

/** A closed stroke as a polygon, or null if its outline crosses itself. */
export function strokeToShape(stroke: readonly Pt[]): Pt[] | null {
  // The pen usually ends on or near the first point. Leave that overlap out.
  const points = [...stroke];
  while (points.length > 3 && Math.hypot(points.at(-1)![0] - points[0][0], points.at(-1)![1] - points[0][1]) < .08) points.pop();
  // Split the loop at its point farthest from the start, since simplifying needs two different ends.
  const far = points.reduce((best, [x, y], index) =>
    Math.hypot(x - points[0][0], y - points[0][1]) > Math.hypot(points[best][0] - points[0][0], points[best][1] - points[0][1]) ? index : best, 0);
  const outline = [...simplify(points.slice(0, far + 1), .008).slice(0, -1), ...simplify([...points.slice(far), points[0]], .008).slice(0, -1)];
  if (outline.length < 3 || Math.abs(area(outline)) < .2 || selfCrossing(outline)) return null;
  return counterclockwise(outline);
}

// ---------------------------------------------------------------- regions

/** True when the graph only rises or only falls, so it can also be written as x = g(y). */
export function isOneToOne(graph: readonly Pt[]) {
  let rises = 0;
  let falls = 0;
  for (let index = 1; index < graph.length; index++) {
    const change = graph[index][1] - graph[index - 1][1];
    if (change > 1e-9) rises += change;
    if (change < -1e-9) falls -= change;
  }
  return Math.min(rises, falls) < .02 * Math.max(rises, falls, 1e-9);
}

/**
 * The region between a graph and the axis it reaches across to. The pieces split where the
 * graph crosses that axis, so each piece sits on one side of it. Reaching to the y-axis
 * needs a graph that is one-to-one, since each height has to have one x.
 */
export function curveRegion(graph: readonly Pt[], reaches: Axis): Region {
  const pieces: Pt[][] = [];
  let run: Pt[] = [];
  const close = () => {
    if (run.length > 1) {
      const [first, last] = [run[0], run[run.length - 1]];
      const polygon = [point(along(first, reaches), 0, reaches), ...run, point(along(last, reaches), 0, reaches)];
      if (Math.abs(area(polygon)) > 1e-4) pieces.push(counterclockwise(polygon));
    }
    run = [];
  };
  graph.forEach((current, index) => {
    const previous = graph[index - 1];
    if (previous && across(previous, reaches) * across(current, reaches) < 0) {
      const t = across(previous, reaches) / (across(previous, reaches) - across(current, reaches));
      const crossing: Pt = [previous[0] + (current[0] - previous[0]) * t, previous[1] + (current[1] - previous[1]) * t];
      run.push(crossing);
      close();
      run.push(crossing);
    }
    run.push(current);
  });
  close();
  return { pieces, reaches };
}

// ---------------------------------------------------------------- volume

export interface Solid {
  volume: number;
  /** Where the slices start and end along the axis. */
  from: number;
  to: number;
  /** Some slice has a hole, so it is a washer instead of a disc. */
  washers: boolean;
  /** The region has parts on both sides of the axis. Those parts sweep through the same space. */
  bothSides: boolean;
  /** Radii of the slice halfway along. */
  middle: { at: number; outer: number; inner: number };
  /** The largest radius anywhere. */
  reach: number;
}

/**
 * Cut the region with lines perpendicular to the axis. Each cut, turned around the axis, is a
 * disc or a washer: π(R² − r²) times its thickness. Where pieces lie on both sides of the axis
 * they sweep through the same space, so each cut counts the distances it covers once.
 */
export function revolve(region: Region, axis: Axis, slices = 6000): Solid | null {
  const points = region.pieces.flat();
  if (!points.length) return null;
  const from = Math.min(...points.map((p) => along(p, axis)));
  const to = Math.max(...points.map((p) => along(p, axis)));
  const step = (to - from) / slices;
  let volume = 0;
  let washers = false;
  let above = false;
  let below = false;
  let middle = { at: (from + to) / 2, outer: 0, inner: 0 };
  const reach = Math.max(...points.map((p) => Math.abs(across(p, axis))));
  for (let slice = 0; slice < slices; slice++) {
    const t = from + (slice + .5) * step;
    const reach: [number, number][] = [];
    for (const piece of region.pieces) {
      const hits: number[] = [];
      piece.forEach((a, index) => {
        const b = piece[(index + 1) % piece.length];
        const [ta, tb] = [along(a, axis), along(b, axis)];
        if ((ta <= t) !== (tb <= t)) hits.push(across(a, axis) + (across(b, axis) - across(a, axis)) * (t - ta) / (tb - ta));
      });
      hits.sort((a, b) => a - b);
      for (let index = 0; index + 1 < hits.length; index += 2) {
        const [low, high] = [hits[index], hits[index + 1]];
        if (high > 1e-9) above = true;
        if (low < -1e-9) below = true;
        reach.push(low < 0 && high > 0 ? [0, Math.max(-low, high)] : [Math.min(Math.abs(low), Math.abs(high)), Math.max(Math.abs(low), Math.abs(high))]);
      }
    }
    reach.sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let end = -Infinity;
    let start = 0;
    for (const [inner, outer] of reach) {
      if (inner > end) {
        if (end > -Infinity) covered += end ** 2 - start ** 2;
        [start, end] = [inner, outer];
      } else end = Math.max(end, outer);
    }
    if (end > -Infinity) covered += end ** 2 - start ** 2;
    if (reach.length && reach[0][0] > 1e-3) washers = true;
    volume += Math.PI * covered * step;
    if (slice === slices >> 1) middle = { at: t, outer: Math.max(0, ...reach.map(([, outer]) => outer)), inner: reach.length ? reach[0][0] : 0 };
  }
  return { volume, from, to, washers, bothSides: above && below, middle, reach };
}

/** Writes a volume as a fraction of π or π² when it is one, such as 32π/5. */
export function exactForm(volume: number) {
  // Small denominators first, so 6π² is not mistaken for a close fraction of π.
  for (let denominator = 1; denominator <= 15; denominator++) {
    for (const [unit, tex] of [[Math.PI, '\\pi'], [Math.PI ** 2, '\\pi^2']] as const) {
      const ratio = volume / unit;
      const numerator = Math.round(ratio * denominator);
      if (numerator > 0 && Math.abs(ratio - numerator / denominator) < 4e-5 * ratio) {
        const divisor = gcd(numerator, denominator);
        const [n, d] = [numerator / divisor, denominator / divisor];
        const top = `${n === 1 ? '' : n}${tex}`;
        return d === 1 ? top : `\\frac{${top}}{${d}}`;
      }
    }
  }
  return null;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
