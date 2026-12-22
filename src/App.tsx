import type { ComponentType } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Arrow } from './components/icons';
import { MiniPlot } from './components/MiniPlot';
import { MiniSolid } from './components/MiniSolid';
import { Tex } from './components/ui';
import { Hero } from './home/Hero';
import { Lift } from './home/Lift';
import { Opening } from './home/Opening';
import { functions, type FunctionModel } from './math/functions';
import { reducedMotion } from './story/motion';
import { Story } from './story/Story';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'story' | 'solids'>('home');
  /** The 3D drawer loads only when it is opened, since it brings a 3D library. */
  const [Solids, setSolids] = useState<ComponentType<{ onClose: () => void }> | null>(null);
  const [lifting, setLifting] = useState<DOMRect | null>(null);
  const solidsCard = useRef<HTMLButtonElement>(null);
  const lastWasSolids = useRef(false);
  const [model, setModel] = useState<FunctionModel>(functions[0]);
  /** Where the chosen card's graph was when it was clicked. Set only while the graph grows from there. */
  const [opening, setOpening] = useState<DOMRect | null>(null);
  const lastCard = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  useLayoutEffect(() => {
    if (screen !== 'home') window.scrollTo(0, 0);
    else if (returning.current) (lastWasSolids.current ? solidsCard : lastCard).current?.focus({ preventScroll: true });
  }, [screen]);

  function choose(choice: FunctionModel, card: HTMLElement) {
    if (opening || lifting) return;
    lastWasSolids.current = false;
    setModel(choice);
    if (reducedMotion()) setScreen('story');
    else setOpening(card.querySelector('.mini-plot')!.getBoundingClientRect());
  }

  function enterStory() {
    setOpening(null);
    setScreen('story');
  }

  function openSolids(card: HTMLElement) {
    if (opening || lifting) return;
    lastWasSolids.current = true;
    import('./solids/Solids').then((module) => setSolids(() => module.default));
    if (reducedMotion()) setScreen('solids');
    else setLifting(card.querySelector('.mini-plot')!.getBoundingClientRect());
  }

  function enterSolids() {
    setLifting(null);
    setScreen('solids');
  }

  function restart() {
    returning.current = true;
    setScreen('home');
  }

  if (screen === 'story') return <Story model={model} onRestart={restart} />;
  if (screen === 'solids' && Solids) return <Solids onClose={restart} />;

  const chosen = functions.findIndex((choice) => choice === model);
  return (
    <main data-opening={opening !== null || lifting !== null}>
      <Hero model={functions[0]} startAtEnd={returning.current}>
        <section className="picker" aria-labelledby="picker-title">
          <h2 id="picker-title">Choose a function</h2>
          <div className="picker__cards">
            {functions.map((choice, index) => (
              <button key={choice.id} className="layer-card card" type="button" ref={choice === model ? lastCard : undefined}
                style={{ '--away': lifting ? -1 : Math.sign(index - chosen) }} onClick={(event) => choose(choice, event.currentTarget)}>
                <span className="layer-card__secondary">{choice.name} <Arrow /></span>
                <span className="layer-card__primary">
                  <MiniPlot model={choice} />
                  <Tex>{choice.equations.f}</Tex>
                </span>
              </button>
            ))}
            <button className="layer-card card" type="button" ref={solidsCard} style={{ '--away': lifting ? 0 : 1 }} onClick={(event) => openSolids(event.currentTarget)}>
              <span className="layer-card__secondary">3D drawer <Arrow /></span>
              <span className="layer-card__primary">
                <MiniSolid />
                <Tex>{'V=\\pi\\int_a^b\\left[R(x)\\right]^2dx'}</Tex>
              </span>
            </button>
          </div>
        </section>
      </Hero>
      {opening && <Opening model={model} from={opening} onDone={enterStory} />}
      {lifting && <Lift from={lifting} ready={Solids !== null} onDone={enterSolids} />}
    </main>
  );
}
