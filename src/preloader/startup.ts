import gsap from 'gsap';

// Only work needed for the initial view counts. Catalog media and the editor load on demand.
const weight = { modules: 18, document: 12, interface: 16, hero: 22, fonts: 16, scene: 16 };
type Milestone = keyof typeof weight;

export function startStartupLoader() {
  const element = document.getElementById('startup-loader');
  if (!element || element.hidden) return () => {};
  const overlay = element;
  const stage = overlay.querySelector<HTMLElement>('.startup-loader__stage')!;
  const caption = overlay.querySelector<HTMLElement>('.startup-loader__caption')!;
  const meter = overlay.querySelector<HTMLElement>('[role="progressbar"]')!;
  const number = overlay.querySelector<HTMLElement>('.startup-loader__number')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const loaded = new Set<Milestone>();
  const displayed = { percent: 0 };
  let percent = 0;
  let disposed = false;
  let warmup = 0;
  let animationDeadline = 0;
  let releaseFilm: (() => void) | undefined;
  let progressTween: gsap.core.Tween | undefined;
  let fade: gsap.core.Timeline | undefined;

  const finish = () => overlay.dispatchEvent(new Event('startup:finish'));

  function fadeFallback() {
    if (reduced.matches || document.hidden) { finish(); return; }
    if (fade) return;
    fade = gsap.timeline({ onComplete: finish })
      .to(overlay, { opacity: 0, duration: .36, ease: 'sine.inOut' });
  }

  function showProgress() {
    const wholePercent = Math.floor(displayed.percent);
    overlay.style.setProperty('--startup-progress', String(displayed.percent / 100));
    meter.setAttribute('aria-valuenow', String(wholePercent));
    number.textContent = `${wholePercent}%`;
    if (wholePercent === 100 && overlay.dataset.renderer === 'fallback') fadeFallback();
  }

  function animateProgress() {
    progressTween?.kill();
    if (reduced.matches || document.hidden) {
      displayed.percent = percent;
      showProgress();
      return;
    }
    progressTween = gsap.to(displayed, {
      percent,
      duration: Math.max(.22, (percent - displayed.percent) / 70),
      ease: 'none',
      onUpdate: showProgress,
    });
  }

  function complete(step: Milestone) {
    if (disposed || loaded.has(step)) return;
    loaded.add(step);
    percent += weight[step];
    animateProgress();
  }

  function stopFilm() {
    releaseFilm?.();
    releaseFilm = undefined;
  }

  function fallback() {
    if (disposed) return;
    stopFilm();
    gsap.set([overlay, caption], { clearProps: 'opacity,transform' });
    overlay.dataset.renderer = 'fallback';
    complete('scene');
    if (displayed.percent === 100) fadeFallback();
  }

  function motionChanged() {
    if (!reduced.matches) return;
    fallback();
    if (!disposed) animateProgress();
  }

  const documentReady = () => complete('document');

  overlay.addEventListener('startup:dispose', () => {
    disposed = true;
    cancelAnimationFrame(warmup);
    clearTimeout(animationDeadline);
    document.removeEventListener('DOMContentLoaded', documentReady);
    reduced.removeEventListener('change', motionChanged);
    progressTween?.kill();
    fade?.kill();
    stopFilm();
  }, { once: true });

  complete('modules');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', documentReady, { once: true });
  else documentReady();
  reduced.addEventListener('change', motionChanged);

  const sceneModule = reduced.matches ? null : import('./cakeFilm').catch(() => null);
  if (!sceneModule) fallback();

  return () => {
    if (disposed || loaded.has('interface')) return;
    complete('interface');
    // The storefront is mounted. Slow images, fonts or WebGL cannot hold it behind the overlay.
    animationDeadline = window.setTimeout(finish, 4000);
    const hero = document.querySelector<HTMLImageElement>('.hero-image');
    if (hero) void hero.decode().then(() => complete('hero'), () => complete('hero'));
    else complete('hero');
    // Let the committed page select its fonts before waiting for them.
    hero?.getBoundingClientRect();
    void document.fonts.ready.then(() => complete('fonts'), () => complete('fonts'));

    if (!sceneModule || reduced.matches) return;
    warmup = requestAnimationFrame(() => {
      void sceneModule.then(module => {
        if (disposed || overlay.dataset.renderer === 'fallback') return;
        if (!module) { fallback(); return; }
        releaseFilm = module.mountCakeFilm(stage, overlay, caption, {
          progress: () => displayed.percent / 100,
          ready: () => { overlay.dataset.renderer = 'webgl'; complete('scene'); },
          failed: fallback,
          finished: finish,
        });
      }).catch(fallback);
    });
  };
}
