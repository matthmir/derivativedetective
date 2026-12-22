import { useLayoutEffect, useState } from 'preact/hooks';
import { MiniSolid } from '../components/MiniSolid';
import { smooth } from '../story/motion';
import { clamp } from '../story/timeline';

const growTime = 850;

/**
 * Grows a card's picture into the full screen, tipping it like the function cards do, while the
 * picture fades into the empty graph paper the 3D drawer opens on.
 */
export function Lift({ from, ready, onDone }: { from: DOMRect; ready: boolean; onDone: () => void }) {
  const [time, setTime] = useState(0);

  useLayoutEffect(() => {
    let start: number | undefined;
    let frame = requestAnimationFrame(function tick(now) {
      start ??= now;
      setTime(now - start);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useLayoutEffect(() => {
    if (ready && time >= growTime) onDone();
  }, [ready, time >= growTime]);

  const t = clamp(time / growTime);
  const grown = t < .5 ? 8 * t ** 4 : 1 - (2 - 2 * t) ** 4 / 2;
  const [width, height] = [innerWidth, innerHeight];
  const box = {
    left: from.left * (1 - grown), top: from.top * (1 - grown),
    width: from.width + (width - from.width) * grown, height: from.height + (height - from.height) * grown,
  };
  const lift = Math.sin(Math.PI * grown);
  const side = clamp((from.left + from.width / 2) / width) * 2 - 1;
  return (
    <div className="opening" aria-hidden="true">
      <div className="opening__backdrop" style={{ opacity: smooth(.1, .75, t) }} />
      <div className="lift" style={{
        left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, borderRadius: `${8 * (1 - grown)}px`,
        transform: `perspective(${width}px) rotateX(${(lift * 16).toFixed(2)}deg) rotateY(${(lift * side * -18).toFixed(2)}deg)`,
      }}>
        <div className="lift__picture" style={{ opacity: 1 - smooth(.35, .8, t) }}><MiniSolid /></div>
      </div>
    </div>
  );
}
