# The Derivative Detective

Interactive companion site for an AP Calculus AB/BC project on reconstructing functions from their first and second derivatives.

Built with Preact + TypeScript (Vite), KaTeX for math, and custom SVG graphs. No backend.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173.

## Build a static copy

```
npm run build
```

The finished site is in `dist/`. Because it uses relative paths, you can host that folder anywhere (GitHub Pages, Netlify, a school web server).

## How it works

The three functions (the quintic, `x³ - 3x` and `sin x`) are in `src/math/functions.ts` with their derivatives, antiderivatives, graph bounds and starting constants. To add one, define it there and add it to `functions`. The code computes polynomial derivatives and antiderivatives from the coefficients.

**Title page.** Scrolling or pressing Start zooms the camera into the dot of the "i" in "Detective". The graph paper shows through the letters. The code is in `src/home/Hero.tsx`. The letters are outlines in `src/home/titlePath.ts`, so changing the words means running `animations/title_path.py` again.

**Choosing a function.** The card's graph grows until it fills the screen, then its curve undraws. `src/home/Opening.tsx` draws this.

**The story.** Scrolling draws the curves. Nothing plays by itself. The `start` values in `src/story/timeline.ts` set each chapter's length. The page stops at the end of the derivative section until you press Next. After that you can scroll through both sections.

**The doodle guy.** He sits at the bottom left. Draw sends him along every curve in the section you are in, starting from an empty graph. Scrolling sends him back to his corner. The code is in `src/story/Doodle.tsx`.

**Finding C₁ and C₂.** In the last chapter you draw a curve and the site finds the closest one in the family F₂(x) = base(x) + C₁x + C₂. It subtracts the base from your drawing, which leaves C₁x + C₂, and fits a line to the result by linear regression. The slope of the line is C₁ and the intercept is C₂. Distance is measured straight to the curve, so steep parts don't count for more, and stray marks such as a hook at the end are ignored. The code is in `src/math/fit.ts` and runs in the browser.

**3D drawer.** The fourth card covers AP Calculus Unit 8: 8.9 Disc method and 8.11 Washer method. You draw a region or pick a preset, then turn it around the x-axis or the y-axis. The region sweeps around the axis and becomes a solid you can drag to see from any side.

- An open stroke is read as a curve y = f(x). Its region runs from the curve to the x-axis, or to the y-axis when the curve is one-to-one. A closed stroke is read as a shape. A shape that crosses itself is refused.
- The volume comes from slicing the region perpendicular to the axis, 6000 slices, and adding up π(R² − r²) times the slice width. This covers discs, washers and regions that touch or cross the axis. It is checked against the exact answer for every preset, such as 32π/5 for y = x² on [0, 2] around the x-axis and 6π² for the torus.
- Presets show the integral with its real limits and radii. "Show one disc" or "Show one washer" draws a single slice inside the solid.
- The code is in `src/solids/`: `region.ts` reads strokes and computes volumes, `presets.ts` holds the presets and their integrals, `scene.ts` draws with three.js, and `Solids.tsx` is the page. three.js loads only when the 3D drawer opens.

## Animation source videos

To make the animation source videos again with Manim Community 0.22.1:

```
python -m manim --resolution 3840,2160 --fps 60 animations/quintic.py Derivatives IntegratingTwice
```

The browser assets are in `public/animations/` as `derivatives` and `integration`.

## Credits

- The title zoom is adapted from Glyph Portal by [Christian Katzmann](https://ktzm.dk), MIT.
- The buttons, cards, tabs and dark colors copy [Kumo](https://kumo-ui.com) by Cloudflare, [MIT](public/licenses/kumo.txt).
- The arrows are from [Phosphor Icons](https://phosphoricons.com), [MIT](public/licenses/phosphor-icons.txt).
- The 3D drawer uses [three.js](https://threejs.org), [MIT](public/licenses/three.txt).
- The curve reveal adapts [SmoothUI SVG Draw on Scroll](https://smoothui.dev/docs/components/svg-draw-on-scroll), [MIT](public/licenses/smoothui.txt).
