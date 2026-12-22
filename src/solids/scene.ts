import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, LatheGeometry, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Scene, Shape, ShapeGeometry, ShapeUtils, Spherical, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { limit, simplify, type Axis, type Pt, type Region, type Solid } from './region';

const blue = '#56aaff';
const orange = '#ffc075';
/** Room around the plane for the tick labels, in graph units. */
const flatMargin = .9;
/** Where the camera looks from once the solid is built: a little from the side and above. */
const sideView = { theta: -.55, phi: Math.PI / 2 - .38 };
const tiltTime = 1000;
const sweepTime = 2600;
const unsweepTime = 650;

const ease = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function turn([x, y]: Pt, angle: number, axis: Axis, out: number[]) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  if (axis === 'x') out.push(x, y * cos, y * sin);
  else out.push(x * cos, y, x * sin);
}

const across = ([x, y]: Pt, axis: Axis) => axis === 'x' ? y : x;

interface View { theta: number; phi: number; target: Vector3; size: number; zoom: number }
interface Motion { start: number; duration: number; step: (t: number) => void; done?: () => void }

/**
 * The drawing plane and the solid made by turning a region around an axis.
 * Seen straight on, it is a flat graph to draw on. Turning tilts the camera and sweeps the region around.
 */
export class SolidScene {
  private renderer: WebGLRenderer;
  private labels: CSS2DRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, -100, 100);
  private controls: OrbitControls;
  private view: View = { theta: 0, phi: Math.PI / 2, target: new Vector3(), size: 1, zoom: 1 };
  private motions: Motion[] = [];
  private frame = 0;
  private dirty = true;
  private width = 1;
  private height = 1;

  private region: Region | null = null;
  /** The region's outlines, with fewer points, for building meshes. */
  private outlines: Pt[][] = [];
  private caps: number[][] = [];
  private axis: Axis | null = null;
  private sweep = 0;
  private solid: Solid | null = null;
  private slicing = false;

  private fill = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ color: blue, transparent: true, opacity: .2, depthWrite: false, side: DoubleSide }));
  private body: Mesh;
  private bodyMaterials = [
    new MeshStandardMaterial({ color: blue, roughness: .5, metalness: .05, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    new MeshStandardMaterial({ color: '#9fcfff', roughness: .7, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
  ];
  private ribs = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .3 }));
  private slice = new Mesh(new BufferGeometry(), new MeshStandardMaterial({ color: orange, roughness: .6, side: DoubleSide }));
  private lines = new Group();
  private lineMaterials: LineMaterial[] = [];
  private graph: Line2 | null = null;
  private stroke: Line2 | null = null;
  private edges: Line2[] = [];
  private axisLine: Line2;
  private zAxis: Line2;

  constructor(private container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.domElement.className = 'solid-scene__canvas';
    container.append(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'solid-scene__labels';
    container.append(this.labels.domElement);

    this.scene.add(this.camera);
    this.scene.add(new AmbientLight('#ffffff', 1.1));
    const key = new DirectionalLight('#ffffff', 2.2);
    key.position.set(-3, 4, 6);
    this.camera.add(key);
    const rim = new DirectionalLight('#9fc8ff', .8);
    rim.position.set(5, -2, -4);
    this.camera.add(rim);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enabled = false;
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.minZoom = .4;
    this.controls.maxZoom = 4;
    this.controls.addEventListener('change', () => { this.dirty = true; });

    this.buildPlane();
    this.axisLine = this.line([], '#ffffff', 2.2);
    this.zAxis = this.line([0, 0, -limit - .4, 0, 0, limit + .4], '#9c9c9c', 1.2);
    this.zAxis.material.transparent = true;
    this.body = new Mesh(new BufferGeometry(), this.bodyMaterials);
    this.slice.visible = false;
    this.scene.add(this.fill, this.body, this.ribs, this.slice, this.lines);

    this.resize();
    this.view = this.flatView();
    this.frame = requestAnimationFrame(this.tick);
  }

  // ---------------------------------------------------------------- setup

  private line(points: number[], color: string, width: number) {
    const material = new LineMaterial({ color, linewidth: width, worldUnits: false });
    material.resolution.set(this.width, this.height);
    this.lineMaterials.push(material);
    const geometry = new LineGeometry();
    if (points.length) geometry.setPositions(points);
    const line = new Line2(geometry, material);
    line.visible = points.length > 0;
    this.lines.add(line);
    return line;
  }

  private setLine(line: Line2, points: number[]) {
    line.visible = points.length >= 6;
    if (!line.visible) return;
    const geometry = new LineGeometry();
    geometry.setPositions(points);
    line.geometry.dispose();
    line.geometry = geometry;
  }

  private buildPlane() {
    const grid: number[] = [];
    for (let k = -limit; k <= limit; k++) {
      if (k === 0) continue;
      grid.push(k, -limit, 0, k, limit, 0, -limit, k, 0, limit, k, 0);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(grid), 3));
    this.scene.add(new LineSegments(geometry, new LineBasicMaterial({ color: '#2b2b2b' })));
    this.line([-limit - .4, 0, 0, limit + .4, 0, 0], '#a3a3a3', 1.5);
    this.line([0, -limit - .4, 0, 0, limit + .4, 0], '#a3a3a3', 1.5);
    const label = (text: string, x: number, y: number, kind = '') => {
      const element = document.createElement('span');
      element.className = `solid-scene__label ${kind}`;
      element.textContent = text;
      const object = new CSS2DObject(element);
      object.position.set(x, y, 0);
      this.scene.add(object);
    };
    for (let k = -limit; k <= limit; k++) {
      if (!k) continue;
      label(String(k).replace('-', '−'), k, -.32);
      label(String(k).replace('-', '−'), -.3, k);
    }
    label('0', -.25, -.3);
    label('x', limit + .75, 0, 'solid-scene__label--axis');
    label('y', 0, limit + .7, 'solid-scene__label--axis');
  }

  resize() {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(this.width, this.height);
    this.labels.setSize(this.width, this.height);
    for (const material of this.lineMaterials) material.resolution.set(this.width, this.height);
    if (!this.axis || this.sweep === 0) this.view = { ...this.view, size: this.flatView().size };
    this.dirty = true;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.renderer.dispose();
    this.scene.traverse((object) => {
      if ('geometry' in object) (object.geometry as BufferGeometry).dispose();
    });
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }

  // ---------------------------------------------------------------- the camera

  /** Straight on, with the whole plane in view. */
  private flatView(): View {
    const half = limit + flatMargin;
    return { theta: 0, phi: Math.PI / 2, target: new Vector3(), size: Math.max(half, half * this.height / this.width), zoom: 1 };
  }

  private sideView(axis: Axis, solid: Solid): View {
    const middle = (solid.from + solid.to) / 2;
    const reach = Math.hypot((solid.to - solid.from) / 2, solid.reach) * 1.18;
    const target = axis === 'x' ? new Vector3(middle, 0, 0) : new Vector3(0, middle, 0);
    return { ...sideView, target, size: Math.max(reach, reach * this.height / this.width, 2), zoom: 1 };
  }

  private currentView(): View {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new Spherical().setFromVector3(offset);
    return { theta: spherical.theta, phi: spherical.phi, target: this.controls.target.clone(), size: this.view.size, zoom: this.camera.zoom };
  }

  private place(view: View) {
    this.view = view;
    const { theta, phi, target, size, zoom } = view;
    const aspect = this.width / this.height;
    this.camera.left = -size * aspect;
    this.camera.right = size * aspect;
    this.camera.top = size;
    this.camera.bottom = -size;
    this.camera.zoom = zoom;
    this.camera.position.copy(target).add(new Vector3().setFromSpherical(new Spherical(30, phi, theta)));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
    this.controls.target.copy(target);
    this.dirty = true;
  }

  private blend(from: View, to: View, t: number): View {
    // Turn the short way around.
    let theta = to.theta - from.theta;
    theta -= Math.round(theta / (2 * Math.PI)) * 2 * Math.PI;
    return {
      theta: from.theta + theta * t, phi: lerp(from.phi, to.phi, t), target: from.target.clone().lerp(to.target, t),
      size: lerp(from.size, to.size, t), zoom: lerp(from.zoom, to.zoom, t),
    };
  }

  // ---------------------------------------------------------------- the region and the solid

  /** A new region to show flat. Any solid goes away. */
  setRegion(region: Region | null, graph: Pt[] | null) {
    this.motions = [];
    this.region = region;
    this.outlines = (region?.pieces ?? []).map((piece) => {
      const outline = simplify([...piece, piece[0]], .004).slice(0, -1);
      return outline.length >= 3 ? outline : [...piece];
    });
    this.caps = this.outlines.map((outline) => ShapeUtils.triangulateShape(outline.map(([x, y]) => new Vector2(x, y)), []).flat());
    this.fill.geometry.dispose();
    this.fill.geometry = region?.pieces.length
      ? new ShapeGeometry(region.pieces.map((piece) => new Shape(piece.map(([x, y]) => new Vector2(x, y)))))
      : new BufferGeometry();
    const outline = region && region.reaches === null && region.pieces[0] ? [...region.pieces[0], region.pieces[0][0]] : null;
    const graphLine = graph ?? outline;
    this.graph ??= this.line([], blue, 3);
    this.setLine(this.graph, (graphLine ?? []).flatMap(([x, y]) => [x, y, 0]));
    this.axis = null;
    this.solid = null;
    this.setSweep(0);
    this.controls.enabled = false;
    this.place(this.flatView());
  }

  /** The stroke being drawn, in white. */
  setStroke(points: readonly Pt[]) {
    this.stroke ??= this.line([], '#ffffff', 2.5);
    this.setLine(this.stroke, points.flatMap(([x, y]) => [x, y, .01]));
    this.dirty = true;
  }

  /** A point on the plane under the pointer, while the plane is seen straight on. */
  planePoint(clientX: number, clientY: number): Pt | null {
    if (this.sweep > 0 || Math.abs(this.view.theta) > 1e-6 || Math.abs(this.view.phi - Math.PI / 2) > 1e-6) return null;
    const bounds = this.renderer.domElement.getBoundingClientRect();
    const point = new Vector3((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2, 0).unproject(this.camera);
    return [Math.max(-limit, Math.min(limit, point.x)), Math.max(-limit, Math.min(limit, point.y))];
  }

  /** Sweep the region around an axis, then let the camera be dragged around. */
  revolve(axis: Axis, solid: Solid, onDone: () => void, instant = false) {
    this.motions = [];
    this.controls.enabled = false;
    this.slicing = false;
    const begin = () => {
      this.axis = axis;
      this.solid = solid;
      this.setLine(this.axisLine, axis === 'x' ? [-limit - 2, 0, 0, limit + 2, 0, 0] : [0, -limit - 2, 0, 0, limit + 2, 0]);
      const from = this.currentView();
      const to = this.sideView(axis, solid);
      const finish = () => {
        this.controls.enabled = true;
        onDone();
      };
      if (instant) {
        this.place(to);
        this.setSweep(2 * Math.PI);
        finish();
        return;
      }
      this.animate(tiltTime, (t) => this.place(this.blend(from, to, ease(t))));
      this.animate(tiltTime * .55 + sweepTime, (t) => this.setSweep(2 * Math.PI * ease(clamp((t * (tiltTime * .55 + sweepTime) - tiltTime * .55) / sweepTime))), finish);
    };
    // A solid already on screen unwinds first.
    if (this.sweep > 0 && !instant) {
      const from = this.sweep;
      this.animate(unsweepTime, (t) => this.setSweep(from * (1 - ease(t))), begin);
    } else begin();
  }

  /** Unwind the solid and go back to the flat plane. */
  flatten(onDone: () => void, instant = false) {
    this.motions = [];
    this.controls.enabled = false;
    this.showSlice(false);
    const from = this.currentView();
    const sweep = this.sweep;
    const done = () => {
      this.axis = null;
      this.solid = null;
      this.setLine(this.axisLine, []);
      onDone();
    };
    if (instant) {
      this.setSweep(0);
      this.place(this.flatView());
      done();
      return;
    }
    this.animate(1100, (t) => {
      this.setSweep(sweep * (1 - ease(clamp(t / .6))));
      this.place(this.blend(from, this.flatView(), ease(clamp((t - .3) / .7))));
    }, done);
  }

  /** See through the solid to one disc or washer in the middle. */
  showSlice(on: boolean) {
    this.slicing = on && !!this.solid && this.sweep >= 2 * Math.PI - 1e-6;
    const [lateral] = this.bodyMaterials;
    lateral.transparent = this.slicing;
    lateral.opacity = this.slicing ? .22 : 1;
    lateral.depthWrite = !this.slicing;
    lateral.needsUpdate = true;
    this.slice.visible = this.slicing;
    if (this.slicing && this.solid && this.axis) {
      const { middle, from, to } = this.solid;
      const thickness = Math.max(.06, (to - from) / 16);
      const inner = middle.inner > 1e-3 ? middle.inner : 0;
      const profile = [[inner, -thickness / 2], [middle.outer, -thickness / 2], [middle.outer, thickness / 2], [inner, thickness / 2], [inner, -thickness / 2]]
        .map(([x, y]) => new Vector2(x, y));
      this.slice.geometry.dispose();
      this.slice.geometry = new LatheGeometry(profile, 96);
      this.slice.rotation.set(0, 0, this.axis === 'x' ? -Math.PI / 2 : 0);
      this.slice.position.set(this.axis === 'x' ? middle.at : 0, this.axis === 'y' ? middle.at : 0, 0);
    }
    this.dirty = true;
  }

  private setSweep(sweep: number) {
    this.sweep = sweep;
    const full = sweep >= 2 * Math.PI - 1e-6;
    this.fill.visible = sweep === 0 && !!this.region;
    this.body.visible = sweep > 0 && !!this.axis;
    this.ribs.visible = this.body.visible;
    this.zAxis.material.opacity = clamp(Math.abs(Math.sin(this.view.theta)) * 3 + Math.abs(Math.cos(this.view.phi)) * 3);
    for (const edge of this.edges) edge.visible = false;
    if (!this.body.visible || !this.axis) {
      this.dirty = true;
      return;
    }
    const axis = this.axis;
    const steps = Math.max(2, Math.ceil(96 * sweep / (2 * Math.PI)));
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];

    // The side of the solid: every edge of the outline, swept around.
    for (const outline of this.outlines) {
      const count = outline.length;
      const edgeNormal = outline.map((a, index) => {
        const b = outline[(index + 1) % count];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[1] - a[1]) / length, -(b[0] - a[0]) / length] as Pt;
      });
      const smooth = (index: number, own: Pt): Pt => {
        const other = edgeNormal[(index + count) % count];
        if (own[0] * other[0] + own[1] * other[1] < .82) return own;
        const length = Math.hypot(own[0] + other[0], own[1] + other[1]);
        return [(own[0] + other[0]) / length, (own[1] + other[1]) / length];
      };
      outline.forEach((a, index) => {
        const b = outline[(index + 1) % count];
        // An edge on the axis sweeps out nothing.
        if (Math.abs(across(a, axis)) < 1e-6 && Math.abs(across(b, axis)) < 1e-6) return;
        const own = edgeNormal[index];
        const [na, nb] = [smooth(index - 1, own), smooth(index + 1, own)];
        const first = positions.length / 3;
        for (let step = 0; step <= steps; step++) {
          const angle = sweep * step / steps;
          turn(a, angle, axis, positions);
          turn(b, angle, axis, positions);
          turn(na, angle, axis, normals);
          turn(nb, angle, axis, normals);
          if (step) {
            const at = first + step * 2;
            indices.push(at - 2, at - 1, at + 1, at - 2, at + 1, at);
          }
        }
      });
    }
    const sideCount = indices.length;
    // The two flat faces where the sweep starts and ends, until it closes up.
    if (!full) {
      for (const angle of [0, sweep]) {
        this.outlines.forEach((outline, piece) => {
          const first = positions.length / 3;
          for (const point of outline) {
            turn(point, angle, axis, positions);
            turn([0, 0], 0, axis, normals);
            normals.splice(-3, 3, ...(axis === 'x' ? [0, -Math.sin(angle), Math.cos(angle)] : [-Math.sin(angle), 0, Math.cos(angle)]));
          }
          for (const index of this.caps[piece]) indices.push(first + index);
        });
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setIndex(indices);
    geometry.addGroup(0, sideCount, 0);
    geometry.addGroup(sideCount, indices.length - sideCount, 1);
    this.body.geometry.dispose();
    this.body.geometry = geometry;

    // Lines across the surface every 30°, and rings around it, so the turn is easy to read.
    const ribs: number[] = [];
    for (let angle = 0; angle <= sweep + 1e-9; angle += Math.PI / 6) {
      for (const outline of this.outlines) {
        outline.forEach((a, index) => {
          const b = outline[(index + 1) % outline.length];
          if (Math.abs(across(a, axis)) < 1e-6 && Math.abs(across(b, axis)) < 1e-6) return;
          turn(a, angle, axis, ribs);
          turn(b, angle, axis, ribs);
        });
      }
    }
    for (const outline of this.outlines) {
      let travelled = 0;
      outline.forEach((point, index) => {
        const next = outline[(index + 1) % outline.length];
        travelled += Math.hypot(next[0] - point[0], next[1] - point[1]);
        if (travelled < .45 || Math.abs(across(point, axis)) < 1e-3) return;
        travelled = 0;
        for (let step = 0; step < steps; step++) {
          turn(point, sweep * step / steps, axis, ribs);
          turn(point, sweep * (step + 1) / steps, axis, ribs);
        }
      });
    }
    this.ribs.geometry.dispose();
    this.ribs.geometry = new BufferGeometry();
    this.ribs.geometry.setAttribute('position', new BufferAttribute(new Float32Array(ribs), 3));

    // The leading edge of the sweep, bright, while it is still moving.
    this.outlines.forEach((outline, index) => {
      this.edges[index] ??= this.line([], blue, 3);
      const points: number[] = [];
      for (const point of [...outline, outline[0]]) turn(point, sweep, axis, points);
      this.setLine(this.edges[index], full ? [] : points);
    });
    this.dirty = true;
  }

  // ---------------------------------------------------------------- the loop

  private animate(duration: number, step: (t: number) => void, done?: () => void) {
    this.motions.push({ start: performance.now(), duration, step, done });
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    for (const motion of [...this.motions]) {
      const t = clamp((now - motion.start) / motion.duration);
      motion.step(t);
      if (t === 1) {
        this.motions.splice(this.motions.indexOf(motion), 1);
        motion.done?.();
      }
    }
    if (this.controls.enabled) this.controls.update();
    if (!this.dirty) return;
    this.dirty = false;
    this.zAxis.material.opacity = this.axis ? clamp(Math.abs(Math.sin(new Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)).theta)) * 4) : 0;
    this.zAxis.visible = this.zAxis.material.opacity > 0;
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  };
}

export const sceneColor = new Color(blue);
