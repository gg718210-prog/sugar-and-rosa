import gsap from 'gsap';
import * as THREE from 'three';
import { cakeMaterials, shadowTexture } from '../cake3d/materials';
import { createCakeModel } from '../cake3d/model';
import { disposeScene, studioLight } from '../cake3d/scene';

type FilmEvents = {
  progress: () => number;
  ready: () => void;
  failed: () => void;
  finished: () => void;
};

const { clamp, degToRad, lerp } = THREE.MathUtils;
const arrival = 1.72;
const frameStep = 1000 / 60;
// Position, pitch and arrival cues in the order the layers touch down.
const layerCues = [
  [-1.34, .18, .52, -.24, .12, .92],
  [1.50, .40, -.10, .22, .21, 1.00],
  [-1.65, .71, -.40, -.19, .29, 1.10],
  [1.13, .70, .55, .18, .36, 1.20],
  [-1.62, .99, .27, .23, .43, 1.29],
  [1.69, 1.04, -.52, -.28, .50, 1.37],
  [-.57, 1.32, -.21, .12, .59, 1.48],
] as const;

export function mountCakeFilm(stage: HTMLElement, overlay: HTMLElement, caption: HTMLElement, events: FilmEvents) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const constrained = (memory !== undefined && memory <= 4) || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
  const context = canvas.getContext('webgl2', {
    alpha: true, antialias: !constrained, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true,
  });
  if (!context) throw new Error('Accelerated WebGL 2 is unavailable');
  const debug = context.getExtension('WEBGL_debug_renderer_info');
  const device = debug ? String(context.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
  if (/SwiftShader|llvmpipe|Software Rasterizer|Basic Render Driver/i.test(device)) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    throw new Error('WebGL is running in software');
  }
  const lite = constrained;

  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(29, 1, .2, 60);
  let materials: ReturnType<typeof cakeMaterials> | undefined;
  let lighting: ReturnType<typeof studioLight> | undefined;
  const film = gsap.timeline({ paused: true });
  let frame = 0;
  let disposed = false;
  let sizeObserver: ResizeObserver | undefined;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    film.kill();
    sizeObserver?.disconnect();
    canvas.removeEventListener('webglcontextlost', events.failed);
    lighting?.key.shadow.dispose();
    lighting?.environment.dispose();
    disposeScene(scene, materials ? Object.values(materials) : []);
    renderer.dispose();
    if (!context.isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  };

  try {
    materials = cakeMaterials();
    const cake = createCakeModel(materials, 0, false, true);
    scene.add(cake.model);
    const { rim } = lighting = studioLight(scene, renderer, { shadows: !lite, environmentSize: lite ? 64 : 128 });

    const contact = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 3.6), new THREE.MeshBasicMaterial({
      map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false,
    }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(.13, -.574, -.08);
    scene.add(contact);
    if (!lite) {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.ShadowMaterial({ opacity: .12, depthWrite: false }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -.58;
      floor.receiveShadow = true;
      scene.add(floor);
    }

    const pose = { wide: 1, yaw: -.38, sweep: 0, gleam: 0 };
    const pieces: Array<{
      object: THREE.Object3D; home: THREE.Vector3; rest: THREE.Euler; offset: THREE.Vector3;
      amount: number; tilt: number; phase: number;
    }> = [];
    function cue(object: THREE.Object3D, x: number, y: number, z: number, tilt: number, start: number, end: number) {
      const piece = {
        object, home: object.position.clone(), rest: object.rotation.clone(),
        offset: new THREE.Vector3(x, y, z), amount: 1, tilt, phase: pieces.length * 1.71,
      };
      pieces.push(piece);
      film.to(piece, { amount: 0, duration: end - start, ease: 'sine.inOut' }, start);
    }

    const topping = cake.layers[cake.layers.length - 1].group;
    cake.layers.slice(0, -1).forEach(({ group }, i) => {
      const [x, y, z, tilt, start, end] = layerCues[i];
      cue(group, x, y, z, tilt, start, end);
    });
    const [cream, ...garnishes] = topping.children;
    cue(cream, .92, 1.07, -.15, .16, .64, 1.55);
    garnishes.forEach((garnish, i) => {
      const angle = i * 2.4 + .45;
      const distance = 1.7 + (i % 3) * .36;
      cue(garnish, Math.cos(angle) * distance, .55 + Math.sin(angle) * 1.22,
        Math.sin(angle * .69) * .82, i % 2 ? -.65 : .60,
        .67 + (i % 5) * .049, 1.51 + (i % 5) * .041);
    });
    film
      .to(pose, { wide: 0, duration: arrival - .63, ease: 'sine.inOut' }, .63)
      .to(pose, { yaw: -.14, duration: arrival - .15, ease: 'sine.inOut' }, .15)
      .to(pose, { yaw: .18, sweep: 1, duration: .65, ease: 'sine.inOut' }, arrival)
      .to(pose, { gleam: .65, duration: .29, ease: 'sine.out' }, arrival + .02)
      .to(pose, { gleam: 0, duration: .34, ease: 'sine.in' }, arrival + .31)
      .to(caption, { opacity: 0, y: 5, duration: .28, ease: 'sine.inOut' }, arrival + .23)
      .to(overlay, { opacity: 0, duration: .43, ease: 'sine.inOut' }, arrival + .38);
    const end = film.duration();

    let aspect = 1;
    let pixelLimit = lite ? .47e6 : 1.12e6;
    let sampleCount = 0;
    let slow = 0;
    let previous = 0;
    let nextDraw = 0;
    let clock = 0;
    let time = 0;
    let pace = 1;

    function resize() {
      const { width, height } = stage.getBoundingClientRect();
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      aspect = w / h;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.16 : 1.5, Math.sqrt(pixelLimit / (w * h))));
      renderer.setSize(w, h, false);
    }

    function paint(now: number) {
      if (now + .9 < nextDraw) {
        frame = requestAnimationFrame(paint);
        return;
      }
      nextDraw = now - nextDraw > frameStep ? now + frameStep : nextDraw + frameStep;
      const elapsed = previous ? Math.min((now - previous) / 1000, .30) : 0;
      const first = !previous;
      if (first) pace = clamp(2.34 / Math.max(1.42, 2.95 - now / 1000), 1, 1.65);
      previous = now;
      clock += elapsed;
      const motionTime = elapsed * pace;

      if (time < arrival) {
        const progress = events.progress();
        const target = progress === 1 ? arrival : arrival * progress * .86;
        const remainder = Math.max(0, target - time);
        time += Math.min(motionTime * 1.16, remainder * (1 - Math.exp(-12 * motionTime)));
        if (progress === 1 && arrival - time < .015) time = arrival;
      } else {
        time = Math.min(end, time + motionTime);
      }
      film.time(time);

      const widthScale = clamp(aspect * .94, .61, 1);
      for (const { object, home, rest, offset, amount, phase, tilt } of pieces) {
        const drift = amount * amount;
        const path = Math.sin(Math.PI * amount);
        object.position.set(
          home.x + offset.x * amount * widthScale + Math.sin(clock * .9 + phase) * .074 * drift,
          home.y + offset.y * amount + .12 * path + Math.sin(clock * 1.34 + phase) * .068 * drift,
          home.z + offset.z * amount + .13 * path,
        );
        object.rotation.set(rest.x + (tilt + Math.sin(clock * .78 + phase) * .17) * amount,
          rest.y + (Math.cos(clock * .82 + phase) * .26 + tilt * .55) * amount,
          rest.z - (tilt * .65 + Math.sin(clock * .92 + phase) * .09) * amount, rest.order);
      }

      cake.model.rotation.y = pose.yaw;
      contact.material.opacity = 1 - pose.wide * .48;
      rim.position.x = 3.1 - pose.sweep * 3.8;
      rim.position.z = -4.5 + pose.sweep * 5.2;
      rim.intensity = 1.39 + pose.gleam;
      const focus = lerp(.84, 1.63, pose.wide);
      const pitch = lerp(.34, .20, pose.wide);
      camera.aspect = aspect;
      camera.fov = lerp(26, 30, pose.wide);
      const view = Math.max(lerp(3.83, 6.05, pose.wide), (3.62 + 2.85 * widthScale * pose.wide) / aspect);
      const distance = view / (2 * Math.tan(degToRad(camera.fov) / 2));
      camera.position.set(.24 * pose.wide, focus + distance * Math.sin(pitch), distance * Math.cos(pitch));
      camera.lookAt(0, focus, 0);
      camera.updateProjectionMatrix();

      try { renderer.render(scene, camera); }
      catch { events.failed(); return; }
      if (first) events.ready();
      else if (++sampleCount === 10) {
        if (slow >= 6 && pixelLimit > .26e6) {
          pixelLimit *= .66;
          renderer.shadowMap.enabled = false;
          resize();
        }
        sampleCount = 0;
        slow = 0;
      } else if (elapsed > .026) slow++;
      if (time === end) events.finished();
      else frame = requestAnimationFrame(paint);
    }

    stage.append(canvas);
    canvas.addEventListener('webglcontextlost', events.failed);
    sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(stage);
    resize();
    if (context.getExtension('KHR_parallel_shader_compile')) {
      void renderer.compileAsync(scene, camera).then(() => {
        if (!disposed) frame = requestAnimationFrame(paint);
      }, () => { if (!disposed) events.failed(); });
    } else frame = requestAnimationFrame(paint);
  } catch (error) {
    dispose();
    throw error;
  }

  return dispose;
}
