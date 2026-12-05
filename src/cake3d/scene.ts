import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { createCakeModel, disposeCakeGeometry } from './model';
import { cakeMaterials, shadowTexture } from './materials';
import { creamColors, fillingColors, fillingHighlights, spongeTints, weightScales, type CakeAppearance } from './appearance';

const { clamp, degToRad, damp } = THREE.MathUtils;
export const ZOOM_MIN = .8;
export const ZOOM_MAX = 1.66;

type SceneEvents = {
  ready: (ready: boolean) => void;
  zoom: (zoom: number) => void;
  reduced: (reduced: boolean) => void;
};

export function studioLight(
  scene: THREE.Scene, renderer: THREE.WebGLRenderer,
  { shadows = true, environmentSize }: { shadows?: boolean; environmentSize?: number } = {},
) {
  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  let environment: THREE.WebGLRenderTarget;
  try {
    environment = generator.fromScene(room, .075, .1, 100, environmentSize ? { size: environmentSize } : undefined);
  } finally {
    generator.dispose();
    room.dispose();
  }
  scene.environment = environment.texture;

  const sky = new THREE.HemisphereLight('#fff0e8', '#87758c', .66);
  const key = new THREE.DirectionalLight('#fff1e0', 2.18);
  key.position.set(-3.9, 8.9, 4.4);
  key.target.position.y = 1.4;
  key.castShadow = shadows;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -3.2;
  key.shadow.camera.right = 3.2;
  key.shadow.camera.top = 4.1;
  key.shadow.camera.bottom = -3.8;
  key.shadow.camera.far = 19;
  key.shadow.normalBias = .024;
  key.shadow.bias = -.00012;
  key.shadow.radius = 4.2;

  const rim = new THREE.DirectionalLight('#ffe9d0', 1.39);
  rim.position.set(3.1, 5.4, -4.5);
  const fill = new THREE.DirectionalLight('#f0e2ff', .37);
  fill.position.set(5, 2.3, 5.2);
  scene.add(sky, key, key.target, rim, fill);
  return { environment, key, rim };
}

export function disposeScene(scene: THREE.Scene, sharedMaterials: THREE.Material[]) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set(sharedMaterials);
  const textures = new Set<THREE.Texture>();
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const materialList = Array.isArray(object.material) ? object.material : [object.material];
    materialList.forEach(material => materials.add(material));
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  textures.forEach(texture => texture.dispose());
  geometries.forEach(geometry => geometry.dispose());
}

export function mountCakeScene(element: HTMLDivElement, events: SceneEvents, initialAppearance?: CakeAppearance) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true });
  if (!context) throw new Error('WebGL 2 is unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, .15, 30);
  const materials = cakeMaterials();
  let shape = initialAppearance?.shape ?? 0;
  let personalized = Boolean(initialAppearance);
  let lighting: ReturnType<typeof studioLight>;
  let cake: ReturnType<typeof createCakeModel>;
  try {
    cake = createCakeModel(materials, shape, personalized);
    scene.add(cake.model);
    lighting = studioLight(scene, renderer);
  } catch (error) {
    disposeScene(scene, Object.values(materials));
    renderer.dispose();
    throw error;
  }

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(50, 50), new THREE.ShadowMaterial({ opacity: .075, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.575;
  floor.receiveShadow = true;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 3.6), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(.13, -.571, -.08);
  scene.add(floor, contact);
  element.appendChild(canvas);

  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const values = { spread: 0, entrance: media.matches ? 1 : 0, spin: media.matches ? 0 : 1, size: weightScales[initialAppearance?.weight ?? 1] };
  type Animated = keyof typeof values;
  const transitions = new Map<Animated, { tween: gsap.core.Tween; start: number; duration: number }>();
  let visible = true;
  let lost = false;
  let disposed = false;
  let ready = false;
  let frame = 0;
  let lastTime = 0;
  let width = 1;
  let height = 1;
  let dpr = Math.min(devicePixelRatio || 1, coarse ? 1.38 : 1.7);
  let shouldSpin = !media.matches;
  let pitch = degToRad(personalized ? 27 : 16);
  let pitchTarget = pitch;
  let yaw = -.28;
  let yawTarget = yaw;
  let zoom = 1;
  let zoomTarget = 1;
  let cursorX = 0;
  let cursorY = 0;
  let lookX = 0;
  let lookY = 0;
  let scrollTarget = 0;
  let scroll = 0;
  let clock = 0;
  let samples = 0;
  let slowFrames = 0;
  let lastAppearance: CakeAppearance | undefined;

  function configure(appearance?: CakeAppearance) {
    if (appearance === lastAppearance) return;
    const nextShape = appearance?.shape ?? 0;
    if (shape !== nextShape || personalized !== Boolean(appearance)) {
      const nextCake = createCakeModel(materials, nextShape, Boolean(appearance));
      scene.remove(cake.model);
      disposeCakeGeometry(cake.model);
      cake.inscription?.dispose();
      cake = nextCake;
      scene.add(cake.model);
      shape = nextShape;
      personalized = Boolean(appearance);
    }
    materials.crust.color.set(spongeTints[appearance?.sponge ?? 0]);
    materials.crumb.color.set(spongeTints[appearance?.sponge ?? 0]);
    materials.jam.color.set(fillingColors[appearance?.filling ?? 0]);
    materials.accent.color.set(fillingHighlights[appearance?.filling ?? 0]);
    materials.cream.color.set(creamColors[appearance?.cream ?? 0]);
    if (appearance) {
      materials.icing.color.set(appearance.color);
      cake.setFilling(appearance.filling);
      cake.setDecoration(appearance.decoration);
      const { r, g, b } = materials.icing.color;
      cake.inscription?.update(appearance.inscription, .213 * r + .715 * g + .072 * b < .24);
    }
    if (appearance?.weight !== lastAppearance?.weight) {
      const next = weightScales[appearance?.weight ?? 1];
      animate('size', next, media.matches || !lastAppearance ? 0 : .29, 'power2.inOut');
    }
    lastAppearance = appearance;
    wake();
  }

  function animate(property: Animated, target: number, duration: number, ease = 'power2.out', delay = 0) {
    transitions.get(property)?.tween.kill();
    transitions.delete(property);
    if (duration === 0) values[property] = target;
    else {
      const tween = gsap.to(values, { [property]: target, duration, ease, lazy: false, paused: true });
      transitions.set(property, { tween, start: performance.now() + delay * 1000, duration });
    }
    wake();
  }

  function resize() {
    const bounds = element.getBoundingClientRect();
    width = Math.max(1, Math.round(bounds.width));
    height = Math.max(1, Math.round(bounds.height));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
  }

  function onScroll() {
    if (!visible || media.matches) return;
    const rect = element.getBoundingClientRect();
    scrollTarget = clamp((window.innerHeight * .52 - rect.top - rect.height * .5) / Math.max(window.innerHeight, rect.height), -1, 1);
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;

  function stopSpinWhileDragging() {
    animate('spin', 0, media.matches ? 0 : .18);
  }

  function syncSpin() {
    animate('spin', shouldSpin && !pointers.size ? 1 : 0, media.matches ? 0 : .4);
  }

  function setZoom(next: number) {
    zoomTarget = clamp(next, ZOOM_MIN, ZOOM_MAX);
    events.zoom(zoomTarget);
    wake();
  }

  function pinchDistance() {
    const [a, b] = Array.from(pointers.values());
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  function pointerDown(event: PointerEvent) {
    if (event.button !== 0 || !ready || lost || pointers.size >= 2) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pinch = pinchDistance();
    if (event.pointerType !== 'touch') element.focus({ preventScroll: true });
    element.setPointerCapture(event.pointerId);
    element.dataset.dragging = 'true';
    stopSpinWhileDragging();
  }

  function pointerMove(event: PointerEvent) {
    const previous = pointers.get(event.pointerId);
    if (previous) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size > 1) {
        const distance = pinchDistance();
        if (pinch > 5 && distance > 5) setZoom(zoomTarget * (distance / pinch));
        pinch = distance;
      } else {
        yawTarget += (event.clientX - previous.x) * .0095;
        pitchTarget = clamp(pitchTarget + (event.clientY - previous.y) * .0049, degToRad(4), degToRad(53));
        wake();
      }
      return;
    }
    if (event.pointerType !== 'mouse' || media.matches) return;
    const rect = element.getBoundingClientRect();
    cursorX = clamp((event.clientX - rect.left) / width * 2 - 1, -1, 1);
    cursorY = clamp((event.clientY - rect.top) / height * 2 - 1, -1, 1);
  }

  function pointerUp(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    pinch = pinchDistance();
    if (!pointers.size) {
      delete element.dataset.dragging;
      syncSpin();
    }
  }

  function pointerLeave() { cursorX = 0; cursorY = 0; }
  function wheel(event: WheelEvent) {
    if (!ready || lost || (document.activeElement !== element && !event.ctrlKey)) return;
    event.preventDefault();
    const multiplier = event.deltaMode === 1 ? 14 : event.deltaMode === 2 ? 110 : 1;
    setZoom(zoomTarget * Math.exp(-event.deltaY * multiplier * .0016));
  }

  function paint(now: number) {
    frame = 0;
    if (disposed || lost || (!visible && ready)) return;
    const elapsed = lastTime ? (now - lastTime) / 1000 : 1 / 60;
    const delta = Math.min(.1, elapsed);
    lastTime = now;
    clock += delta;
    for (const [property, { tween, start, duration }] of transitions) {
      if (now < start) continue;
      const time = Math.min((now - start) / 1000, duration);
      tween.totalTime(time);
      if (time === duration) { tween.kill(); transitions.delete(property); }
    }
    if (ready && !media.matches && elapsed < 1) {
      if (elapsed > .029) slowFrames++;
      if (++samples === 28) {
        if (slowFrames > 20 && dpr > .76) { dpr = Math.max(.75, dpr * .79); resize(); }
        samples = 0; slowFrames = 0;
      }
    }
    yawTarget += Math.min(elapsed, .4) * .33 * values.spin;
    yaw = damp(yaw, yawTarget, media.matches ? 50 : 9.5, delta);
    pitch = damp(pitch, pitchTarget, 9.5, delta);
    zoom = damp(zoom, zoomTarget, 9, delta);
    lookX = damp(lookX, cursorX, 5, delta);
    lookY = damp(lookY, cursorY, 5, delta);
    scroll = damp(scroll, scrollTarget, 4, delta);

    const separation = values.spread;
    const settle = 1 - values.entrance;
    const quiet = media.matches ? 0 : 1;
    const float = Math.sin(clock * 1.31) * .023 * quiet;
    cake.model.position.y = .029 + float - settle * .41;
    cake.model.scale.setScalar(1 - settle * .095);
    cake.model.rotation.y = yaw + lookX * .09 + scroll * .13 - settle * .51;
    cake.pedestal.scale.set(1 + Math.max(0, values.size - 1) * .78, 1, 1 + Math.max(0, values.size - 1) * .78);
    for (const layer of cake.layers) {
      layer.group.scale.setScalar(values.size);
      layer.group.position.y = layer.y * values.size + layer.spread * separation;
      layer.group.position.x = layer.slide * separation;
      layer.group.rotation.y = layer.slide * separation * .28;
    }

    const aspect = width / height;
    const growth = Math.max(0, values.size - 1);
    const view = Math.max(3.84 + separation * 2.08 + growth * 1.9, (3.85 + separation * .35 + growth * 2.1) / aspect);
    const half = view / (zoom * 2);
    camera.left = -half * aspect; camera.right = half * aspect;
    camera.top = half; camera.bottom = -half;
    const focusY = .86 + separation * 1.08 + scroll * .14 + (values.size - 1) * .91;
    const up = pitch - lookY * .035;
    camera.position.set(lookX * .17, focusY + 9 * Math.sin(up), 9 * Math.cos(up));
    camera.lookAt(0, focusY, 0);
    camera.updateProjectionMatrix();
    try { renderer.render(scene, camera); }
    catch { lost = true; events.ready(false); return; }
    if (!ready) { ready = true; events.ready(true); }
    const moving = Math.abs(yaw - yawTarget) + Math.abs(pitch - pitchTarget) + Math.abs(zoom - zoomTarget) > .001;
    if (visible && (!media.matches || values.spin > 0 || transitions.size || moving)) frame = requestAnimationFrame(paint);
  }

  function wake() {
    if (!frame && !disposed && !lost) { lastTime = 0; frame = requestAnimationFrame(paint); }
  }

  const sizeObserver = new ResizeObserver(() => { resize(); onScroll(); wake(); });
  sizeObserver.observe(element);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) { onScroll(); wake(); }
  }, { rootMargin: '55px' });
  intersection.observe(element);

  function motionPreference(event: MediaQueryListEvent) {
    if (event.matches) { shouldSpin = false; cursorX = 0; cursorY = 0; scrollTarget = 0; scroll = 0; lookX = 0; lookY = 0; animate('entrance', 1, 0); }
    events.reduced(event.matches);
    syncSpin();
  }

  function contextLost(event: Event) {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    events.ready(false);
  }

  function contextRestored() {
    lost = false;
    ready = false;
    const refreshed = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    lighting.environment.dispose();
    lighting.environment = refreshed.fromScene(room, .075);
    scene.environment = lighting.environment.texture;
    room.dispose();
    refreshed.dispose();
    wake();
  }

  element.addEventListener('pointerdown', pointerDown);
  element.addEventListener('pointermove', pointerMove);
  element.addEventListener('pointerup', pointerUp);
  element.addEventListener('pointercancel', pointerUp);
  element.addEventListener('lostpointercapture', pointerUp);
  element.addEventListener('pointerleave', pointerLeave);
  element.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('scroll', onScroll, { passive: true });
  media.addEventListener('change', motionPreference);
  canvas.addEventListener('webglcontextlost', contextLost);
  canvas.addEventListener('webglcontextrestored', contextRestored);
  if (!media.matches) animate('entrance', 1, 1.38, 'power3.out', .12);
  events.reduced(media.matches);
  configure(initialAppearance);
  resize();
  onScroll();
  wake();

  return {
    configure,
    rotate(horizontal: number, vertical: number) {
      yawTarget += horizontal;
      pitchTarget = clamp(pitchTarget + vertical, degToRad(4), degToRad(53));
      wake();
    },
    zoom(step: number) { setZoom(zoomTarget + step); },
    exploded(open: boolean) {
      animate('spread', open ? 1 : 0, media.matches ? 0 : 1.22, 'power3.inOut');
    },
    autoRotate(active: boolean) { shouldSpin = active; syncSpin(); },
    reset() {
      yawTarget = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI - .28;
      pitchTarget = degToRad(personalized ? 27 : 16); setZoom(1);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      sizeObserver.disconnect(); intersection.disconnect();
      transitions.forEach(({ tween }) => tween.kill());
      transitions.clear();
      element.removeEventListener('pointerdown', pointerDown);
      element.removeEventListener('pointermove', pointerMove);
      element.removeEventListener('pointerup', pointerUp);
      element.removeEventListener('pointercancel', pointerUp);
      element.removeEventListener('lostpointercapture', pointerUp);
      element.removeEventListener('pointerleave', pointerLeave);
      element.removeEventListener('wheel', wheel);
      window.removeEventListener('scroll', onScroll);
      media.removeEventListener('change', motionPreference);
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('webglcontextrestored', contextRestored);
      delete element.dataset.dragging;
      lighting.key.shadow.dispose();
      lighting.environment.dispose();
      disposeScene(scene, Object.values(materials));
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export type CakeScene = ReturnType<typeof mountCakeScene>;
