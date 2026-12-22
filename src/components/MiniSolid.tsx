import { palette } from '../story/plane';

/** A still picture for the 3D drawer card: y = √x turned around the x-axis. */
export function MiniSolid() {
  const axisY = 125;
  const start = 70;
  const end = 340;
  const radius = (x: number) => 78 * Math.sqrt((x - start) / (end - start));
  const xs = Array.from({ length: 61 }, (_, index) => start + (end - start) * index / 60);
  const top = xs.map((x, index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${(axisY - radius(x)).toFixed(1)}`).join('');
  const bottom = xs.map((x, index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${(axisY + radius(x)).toFixed(1)}`).join('');
  const rings = [130, 190, 250, 310].map((x) => ({ x, r: radius(x) }));
  return (
    <svg className="mini-plot" viewBox="0 0 400 250" aria-hidden="true">
      <g className="plot__grid">
        {[50, 100, 150, 200, 250, 300, 350].map((x) => <line key={x} x1={x} x2={x} y1="0" y2="250" />)}
        {[25, 75, 175, 225].map((y) => <line key={y} x1="0" x2="400" y1={y} y2={y} />)}
        <line className="plot__axis" x1="0" x2="400" y1={axisY} y2={axisY} />
        <line className="plot__axis" x1={start} x2={start} y1="0" y2="250" />
      </g>
      <path className="mini-solid__fill" d={`${top}L${end} ${axisY + radius(end)}${bottom.replace(/^M[^L]*/, '').split('L').reverse().filter(Boolean).map((point) => `L${point}`).join('')}Z`} />
      {rings.map(({ x, r }) => <ellipse key={x} className="mini-solid__ring" cx={x} cy={axisY} rx={r * .22} ry={r} />)}
      <ellipse className="mini-solid__end" cx={end} cy={axisY} rx={radius(end) * .22} ry={radius(end)} stroke={palette[0]} />
      <path className="plot__curve" d={bottom} stroke={palette[0]} opacity=".45" />
      <path className="plot__curve" d={top} stroke={palette[0]} />
    </svg>
  );
}
