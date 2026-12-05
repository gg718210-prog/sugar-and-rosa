import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Layers3, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import type { CakeScene } from './scene';
import referencePhoto from './cake-fallback.jpg';
import type { CakeAppearance } from './appearance';
import './cake3d.css';

export type Cake3DProps = {
  className?: string;
  label?: string;
  fallbackUrl?: string;
  appearance?: CakeAppearance;
  fallback?: ReactNode;
  defer?: boolean;
};

type Status = 'loading' | 'ready' | 'fallback';

export function Cake3D({ className, label = 'Ванильный торт с ягодами и шоколадом', fallbackUrl = referencePhoto, appearance, fallback, defer = false }: Cake3DProps) {
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<CakeScene>(null);
  const latestAppearance = useRef(appearance);
  const zoomLimits = useRef({ min: 0, max: Infinity });
  const hint = useId();
  const [status, setStatus] = useState<Status>('loading');
  const [exploded, setExploded] = useState(false);
  const [auto, setAuto] = useState(() => typeof matchMedia !== 'undefined' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    latestAppearance.current = appearance;
    scene.current?.configure(appearance);
  }, [appearance]);

  useEffect(() => {
    let active = true;
    const element = stage.current;
    if (!element) return;
    const mount = () => {
      void import('./scene').then(({ mountCakeScene, ZOOM_MIN, ZOOM_MAX }) => {
        if (!active) return;
        zoomLimits.current = { min: ZOOM_MIN, max: ZOOM_MAX };
        scene.current = mountCakeScene(element, {
          ready: ready => { if (active) setStatus(ready ? 'ready' : 'fallback'); },
          zoom: setZoom,
          reduced: reduced => { if (reduced) setAuto(false); },
        }, latestAppearance.current);
      }).catch(() => { if (active) setStatus('fallback'); });
    };
    const observer = defer ? new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer?.disconnect(); mount(); }
    }, { rootMargin: '250px' }) : null;
    if (observer) observer.observe(element);
    else mount();
    return () => { active = false; observer?.disconnect(); scene.current?.dispose(); scene.current = null; };
  }, [defer]);

  function toggleLayers() {
    const next = !exploded;
    setExploded(next);
    scene.current?.exploded(next);
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    const current = scene.current;
    if (!current || status !== 'ready') return;
    switch (event.key) {
      case 'ArrowLeft': current.rotate(-.25, 0); break;
      case 'ArrowRight': current.rotate(.25, 0); break;
      case 'ArrowUp': current.rotate(0, .09); break;
      case 'ArrowDown': current.rotate(0, -.09); break;
      case '+': case '=': current.zoom(.16); break;
      case '-': current.zoom(-.16); break;
      case 'Home': current.reset(); break;
      default: return;
    }
    event.preventDefault();
  }

  return <section className={['sr-cake3d', className].filter(Boolean).join(' ')} aria-label={label} data-state={status}>
    <div className="sr-cake3d-viewport">
      <div className="sr-cake3d-stage" ref={stage} role="group" aria-label="Управление трёхмерной моделью торта" aria-describedby={hint} tabIndex={status === 'ready' ? 0 : undefined} onKeyDown={keys} />
      {status === 'fallback' && (fallback ? <div className="sr-cake3d-fallback-content">{fallback}</div> : <img className="sr-cake3d-fallback" src={fallbackUrl} alt={label} width="1024" height="1024" />)}
      {status === 'loading' && <p className="sr-cake3d-loading" role="status">Загрузка 3D-модели…</p>}
    </div>

    {status === 'ready' && <>
      <div className="sr-cake3d-controls" role="group" aria-label="Инструменты 3D-просмотра">
        <button type="button" className="sr-cake3d-layers" aria-pressed={exploded} onClick={toggleLayers}><Layers3 size={19} aria-hidden="true" />{exploded ? 'Собрать торт' : 'Разобрать на слои'}</button>
        <div className="sr-cake3d-actions">
          <button type="button" aria-label={auto ? 'Приостановить вращение' : 'Включить вращение'} title={auto ? 'Приостановить вращение' : 'Включить вращение'} onClick={() => { scene.current?.autoRotate(!auto); setAuto(!auto); }}>{auto ? <Pause size={18} /> : <Play size={18} />}</button>
          <button type="button" aria-label="Уменьшить масштаб" title="Уменьшить масштаб" disabled={zoom <= zoomLimits.current.min} onClick={() => scene.current?.zoom(-.16)}><Minus size={19} /></button>
          <button type="button" aria-label="Увеличить масштаб" title="Увеличить масштаб" disabled={zoom >= zoomLimits.current.max} onClick={() => scene.current?.zoom(.16)}><Plus size={19} /></button>
          <button type="button" aria-label="Сбросить ракурс и масштаб" title="Сбросить ракурс и масштаб" onClick={() => scene.current?.reset()}><RotateCcw size={17} /></button>
        </div>
      </div>
      <p className="sr-cake3d-hint" id={hint}>Потяните торт для вращения. В фокусе также работают стрелки, «+» и «−».</p>
      <p className="sr-cake3d-sr-only" role="status">{exploded ? 'Торт раскрыт по слоям.' : 'Торт собран.'}</p>
    </>}
    {status === 'fallback' && <p className="sr-cake3d-hint" id={hint} role="status">{fallback ? '3D-просмотр недоступен. Эскиз обновляется при выборе настроек.' : '3D-просмотр недоступен. Показана фотография торта из референсов.'}</p>}
  </section>;
}
