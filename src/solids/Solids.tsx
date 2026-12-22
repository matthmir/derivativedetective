import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Close, Icon } from '../components/icons';
import { Tex } from '../components/ui';
import { presetGraph, presets, type Preset, type Setup } from './presets';
import { curveRegion, exactForm, isClosed, isOneToOne, revolve, strokeToGraph, strokeToShape, type Axis, type Pt, type Region } from './region';
import { SolidScene } from './scene';

type Drawing = { kind: 'curve'; graph: Pt[] } | { kind: 'shape'; outline: Pt[] };
type Phase = 'flat' | 'turning' | 'solid';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const number = (value: number) => String(+value.toFixed(2)).replace('-', '−');
const texNumber = (value: number) => String(+value.toFixed(2));

/** A disc is written out in full. A washer names its radii first and defines them on a second line. */
function setupTex({ by, fromTex, toTex, outerTex, innerTex }: Setup): string[] {
  const limits = `_{${fromTex}}^{${toTex}}`;
  if (!innerTex) return [`V=\\pi\\int${limits}\\left(${outerTex}\\right)^2d${by}`];
  return [
    `V=\\pi\\int${limits}\\left(\\left[R(${by})\\right]^2-\\left[r(${by})\\right]^2\\right)d${by}`,
    `R(${by})=${outerTex}`,
    `r(${by})=${innerTex}`,
  ];
}

/** The general integral for a region drawn by hand, with its real limits. */
function drawnTex(axis: Axis, from: number, to: number, washers: boolean, simple: boolean): string {
  const limits = `_{${texNumber(from)}}^{${texNumber(to)}}`;
  if (simple) return `V=\\pi\\int${limits}\\left[${axis === 'x' ? 'f(x)' : 'g(y)'}\\right]^2\\,d${axis}`;
  return washers
    ? `V=\\pi\\int${limits}\\left(\\left[R(${axis})\\right]^2-\\left[r(${axis})\\right]^2\\right)d${axis}`
    : `V=\\pi\\int${limits}\\left[R(${axis})\\right]^2\\,d${axis}`;
}

export default function Solids({ onClose }: { onClose: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<SolidScene | null>(null);
  const stroke = useRef<Pt[] | null>(null);
  const [preset, setPreset] = useState<Preset | null>(presets[0]);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [reaches, setReaches] = useState<Axis>('x');
  const [axis, setAxis] = useState<Axis | null>(null);
  const [phase, setPhase] = useState<Phase>('flat');
  const [slice, setSlice] = useState(false);
  const [problem, setProblem] = useState('');

  const graph = useMemo(() => preset?.kind === 'curve' ? presetGraph(preset) : drawing?.kind === 'curve' ? drawing.graph : null, [preset, drawing]);
  const oneToOne = useMemo(() => !graph || isOneToOne(graph), [graph]);
  const reach: Axis = oneToOne ? reaches : 'x';
  const region = useMemo((): Region | null => {
    if (graph) return curveRegion(graph, reach);
    if (preset?.kind === 'shape') return { pieces: [preset.outline], reaches: null };
    if (drawing?.kind === 'shape') return { pieces: [drawing.outline], reaches: null };
    return null;
  }, [graph, reach, preset, drawing]);
  const solid = useMemo(() => region && axis ? revolve(region, axis) : null, [region, axis]);

  useEffect(() => {
    const view = new SolidScene(stage.current!);
    scene.current = view;
    const observer = new ResizeObserver(() => view.resize());
    observer.observe(stage.current!);
    return () => {
      observer.disconnect();
      view.dispose();
    };
  }, []);

  useEffect(() => {
    scene.current?.setRegion(region, graph);
    setAxis(null);
    setPhase('flat');
    setSlice(false);
  }, [region]);

  useEffect(() => scene.current?.showSlice(slice), [slice]);

  function turn(around: Axis) {
    if (!region?.pieces.length) return;
    const made = revolve(region, around);
    if (!made) return;
    setAxis(around);
    setSlice(false);
    setPhase('turning');
    scene.current!.revolve(around, made, () => setPhase('solid'), reduced());
  }

  function flatten() {
    setSlice(false);
    setPhase('turning');
    scene.current!.flatten(() => {
      setAxis(null);
      setPhase('flat');
    }, reduced());
  }

  function choose(next: Preset) {
    setProblem('');
    setDrawing(null);
    setPreset(next);
  }

  function clear() {
    setProblem('');
    setPreset(null);
    setDrawing(null);
  }

  function readPoint(event: PointerEvent) {
    return scene.current?.planePoint(event.clientX, event.clientY) ?? null;
  }

  const drawable = phase === 'flat';
  const shapeLabel = preset ? preset.name : drawing?.kind === 'shape' ? 'Your shape' : drawing ? 'Your curve' : null;
  const setup = preset && axis ? (preset.kind === 'curve' ? preset.setups[`${reach}-${axis}`] : preset.setups[axis]) : undefined;
  const exact = solid && preset ? exactForm(solid.volume) : null;

  return (
    <main className="solids">
      <div className="solids__stage" ref={stage} data-drawable={drawable} aria-label="Graph. Draw a curve or a closed shape with the pointer." role="img"
        onPointerDown={(event) => {
          if (!drawable || event.button !== 0) return;
          const point = readPoint(event);
          if (!point) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          stroke.current = [point];
          scene.current!.setStroke(stroke.current);
        }}
        onPointerMove={(event) => {
          if (!stroke.current) return;
          const moves = event.getCoalescedEvents?.() ?? [event];
          for (const move of moves.length ? moves : [event]) {
            const point = readPoint(move);
            if (point) stroke.current.push(point);
          }
          scene.current!.setStroke(stroke.current);
        }}
        onPointerUp={() => {
          const points = stroke.current;
          stroke.current = null;
          scene.current!.setStroke([]);
          if (!points || points.length < 3) return;
          if (isClosed(points)) {
            const outline = strokeToShape(points);
            if (!outline) return setProblem('That outline crosses itself. Draw a shape whose edge doesn’t cross.');
            setProblem('');
            setPreset(null);
            setDrawing({ kind: 'shape', outline });
            return;
          }
          const drawn = strokeToGraph(points);
          if (!drawn) return setProblem('That was too short. Draw across at least one unit.');
          setProblem('');
          setPreset(null);
          setDrawing({ kind: 'curve', graph: drawn });
        }}
        onPointerCancel={() => { stroke.current = null; scene.current?.setStroke([]); }} />

      <button className="button button--square solids__close" type="button" aria-label="Close the 3D drawer" onClick={onClose}><Close /></button>
      {phase === 'solid' && <p className="solids__hint">Drag to turn the solid. Scroll or pinch to zoom.</p>}

      <aside className="solids__panel">
        <header>
          <h1>3D drawer</h1>
          <p>Draw a curve or a closed shape, or pick one below. Then turn it around an axis.</p>
        </header>

        <section className="layer-card" aria-labelledby="solids-region">
          <h2 className="layer-card__secondary" id="solids-region">
            <span>Region</span>
            <button className="solids__clear" type="button" disabled={!region || phase !== 'flat'} onClick={clear}>Clear</button>
          </h2>
          <div className="layer-card__primary solids__region">
            <div className="solids__presets">
              {presets.map((option) => (
                <button key={option.id} className="button button--small" type="button" aria-pressed={preset?.id === option.id}
                  disabled={phase === 'turning'} onClick={() => choose(option)}>{option.name}</button>
              ))}
            </div>
            {shapeLabel ? (
              <p className="solids__shape">
                <strong>{shapeLabel}</strong>
                {preset && <Tex>{preset.tex}</Tex>}
              </p>
            ) : <p className="solids__shape">Nothing yet. Draw on the graph or pick a shape.</p>}
            {problem && <p className="solids__problem" role="alert">{problem}</p>}
            {graph && (
              <div className="solids__reach">
                <span>Shade from the curve to the</span>
                <div className="tabs tabs--inline" role="group" aria-label="Shade from the curve to">
                  {(['x', 'y'] as const).map((option) => (
                    <button key={option} type="button" aria-pressed={reach === option} disabled={phase === 'turning' || (option === 'y' && !oneToOne)}
                      onClick={() => setReaches(option)}>{option}-axis</button>
                  ))}
                </div>
                {!oneToOne && <p className="solids__note">Some heights have two x values, so the region can only reach the x-axis.</p>}
              </div>
            )}
          </div>
        </section>

        <div className="solids__turns">
          {(['x', 'y'] as const).map((option) => (
            <button key={option} className={`button button--large ${axis ? '' : 'button--primary'}`} type="button" aria-pressed={axis === option}
              disabled={!region?.pieces.length || phase === 'turning'} onClick={() => turn(option)}>
              <Icon name="rotate" /> Rotate around the {option}-axis
            </button>
          ))}
        </div>

        {solid && axis && phase !== 'flat' && (
          <section className="layer-card solids__result" aria-labelledby="solids-volume" aria-live="polite">
            <h2 className="layer-card__secondary" id="solids-volume">
              <span>{solid.washers ? 'Washer method' : 'Disc method'}</span>
              <span>Topic {solid.washers ? '8.11' : '8.9'}</span>
            </h2>
            <div className="layer-card__primary">
              <div className="solids__formula">
                {(setup ? setupTex(setup) : [drawnTex(axis, solid.from, solid.to, solid.washers, !!graph && reach === axis && !solid.bothSides)])
                  .map((line) => <Tex key={line} block>{line}</Tex>)}
              </div>
              <p className="solids__volume">
                <Tex>{exact ? `V=${exact}\\approx${solid.volume.toFixed(2)}` : `V\\approx${solid.volume.toFixed(2)}`}</Tex>
                <span>cubic units</span>
              </p>
              <p className="solids__note">
                {`Slices are perpendicular to the ${axis}-axis, so the integral is in d${axis}. `}
                {setup?.note ?? ''}{setup?.note ? ' ' : ''}
                {!setup && (solid.washers
                  ? `Each slice is a washer: R(${axis}) is the outer radius and r(${axis}) the inner radius.`
                  : graph && reach === axis && !solid.bothSides
                    ? axis === 'x' ? 'Each slice is a disc whose radius is the height of your curve.' : 'Each slice is a disc. x = g(y) is your curve solved for x.'
                    : `Each slice is a disc of radius R(${axis}).`)}
                {!setup && solid.bothSides && ' Both sides of the region sweep through the same space, so each slice counts that space once.'}
              </p>
              <div className="solids__actions">
                <button className="button" type="button" aria-pressed={slice} disabled={phase !== 'solid'} onClick={() => setSlice(!slice)}>
                  {slice ? 'Hide the slice' : `Show one ${solid.washers ? 'washer' : 'disc'}`}
                </button>
                <button className="button" type="button" disabled={phase !== 'solid'} onClick={flatten}>
                  <Icon name="undo" /> Back to 2D
                </button>
              </div>
            </div>
          </section>
        )}
        <p className="solids__footer">AP Calculus Unit 8: 8.9 Disc method and 8.11 Washer method</p>
      </aside>
    </main>
  );
}
