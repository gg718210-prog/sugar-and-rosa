import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { ArrowUp, Check, X } from 'lucide-react';
import '@fontsource-variable/manrope';
import '@fontsource-variable/cormorant-garamond';
import '@fontsource-variable/cormorant-garamond/wght-italic.css';
import { Builder } from './Builder';
import { isFilePreview, productById } from './catalog';
import { CatalogView, type CatalogMode } from './CatalogView';
import { CartDrawer, Dialog, GalleryDialog, ProductDetails } from './Dialogs';
import { customItem, newItem, parseCart, resolveItem, type CakeConfig, type CartItem } from './shop';
import { Editorial, Footer, Header, Hero, Highlights, NotFound } from './Storefront';
import { startStartupLoader } from './preloader/startup';
import './styles.css';

const storage = { cart: 'sugar-rose.cart.v1', favorites: 'sugar-rose.favorites.v1', dark: 'sugar-rose.dark.v1' };
type Overlay = { type: 'product'; id: string } | { type: 'cart' } | { type: 'gallery'; index: number };

function readLocal(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}

function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* The current session remains usable when storage is disabled. */ }
}

function App() {
  const [cart, setCart] = useState<CartItem[]>(() => parseCart(readLocal(storage.cart)) ?? []);
  const [favorites, setFavorites] = useState<string[]>(() => {
    const saved = readLocal(storage.favorites);
    return Array.isArray(saved) ? saved.filter((value): value is string => typeof value === 'string' && productById.has(value)) : [];
  });
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [mode, setMode] = useState<CatalogMode>('all');
  const [catalogReset, resetCatalog] = useState(0);
  const [showTop, setShowTop] = useState(false);
  const [toast, setToast] = useState<{ text: string; cart: boolean } | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduced = useReducedMotion();
  const totalCount = cart.reduce((sum, item) => sum + item.count, 0);

  useEffect(() => writeLocal(storage.cart, cart), [cart]);
  useEffect(() => writeLocal(storage.favorites, favorites), [favorites]);
  useEffect(() => markStorefrontReady(), []);
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }, []);
  useEffect(() => {
    const update = () => setShowTop(window.scrollY > 840);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => { window.removeEventListener('scroll', update); if (timeout.current) clearTimeout(timeout.current); };
  }, []);

  async function toggleTheme(event: MouseEvent<HTMLButtonElement>) {
    const root = document.documentElement;
    if (root.dataset.themeTransition) return;

    const nextDark = !dark;
    const nextTheme = nextDark ? 'dark' : 'light';
    const applyTheme = () => {
      flushSync(() => {
        root.dataset.theme = nextTheme;
        setDark(nextDark);
      });
      writeLocal(storage.dark, nextDark);
    };

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyTheme();
      return;
    }

    const fadeTheme = async () => {
      root.dataset.themeTransition = typeof CSS.registerProperty === 'function' ? 'fade' : 'legacy-fade';
      // Resolve the previous palette before starting its CSS transitions.
      getComputedStyle(root).getPropertyValue('--paper');
      applyTheme();
      await Promise.allSettled(root.getAnimations().map(animation => animation.finished));
    };

    try {
      if (typeof document.startViewTransition !== 'function' || !CSS.supports('clip-path', 'circle(0px)')) {
        await fadeTheme();
        return;
      }

      const bounds = event.currentTarget.getBoundingClientRect();
      const x = event.detail > 0 ? event.clientX : bounds.left + bounds.width / 2;
      const y = event.detail > 0 ? event.clientY : bounds.top + bounds.height / 2;
      const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 1;
      root.style.setProperty('--theme-reveal-origin', `${x}px ${y}px`);
      root.style.setProperty('--theme-reveal-radius', `${radius}px`);
      root.dataset.themeTransition = 'reveal';

      try {
        const transition = document.startViewTransition(applyTheme);
        // A browser can skip the animation while still applying the theme.
        void transition.ready.catch(() => {});
        await Promise.all([transition.updateCallbackDone, transition.finished]);
      } catch {
        if (root.dataset.theme !== nextTheme) await fadeTheme();
      }
    } finally {
      delete root.dataset.themeTransition;
      root.style.removeProperty('--theme-reveal-origin');
      root.style.removeProperty('--theme-reveal-radius');
    }
  }

  function notify(text: string, added = false) {
    if (timeout.current) clearTimeout(timeout.current);
    setToast({ text, cart: added });
    timeout.current = setTimeout(() => setToast(null), 4200);
  }

  function add(item: CartItem) {
    const info = resolveItem(item);
    if (!info) return false;
    const existing = cart.find(value => value.key === item.key);
    if ((existing?.count ?? 0) + item.count > 20 || (!existing && cart.length >= 100)) {
      notify('Количество этой позиции в корзине достигло лимита.');
      return false;
    }
    setCart(previous => {
      const current = previous.find(value => value.key === item.key);
      return current ? previous.map(value => value.key === item.key ? { ...value, count: Math.min(20, value.count + item.count) } : value) : [...previous, item];
    });
    notify(`В корзине: ${info.name}`, true);
    return true;
  }

  function updateCount(key: string, count: number) {
    setCart(previous => count <= 0 ? previous.filter(item => item.key !== key) : previous.map(item => item.key === key ? { ...item, count: Math.min(count, 20) } : item));
  }

  function toggleFavorite(id: string) {
    setFavorites(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
    if (!overlay) notify(favorites.includes(id) ? 'Убрано из избранного' : 'Добавлено в избранное');
  }

  function showCatalog(next: CatalogMode) {
    setMode(next);
    resetCatalog(value => value + 1);
    if (location.hash === '#catalog') document.getElementById('catalog')?.scrollIntoView();
    else location.hash = 'catalog';
  }

  const openCart = () => { setToast(null); setOverlay({ type: 'cart' }); };
  const openProduct = (id: string) => { if (productById.has(id)) setOverlay({ type: 'product', id }); };
  const close = () => setOverlay(null);
  const product = overlay?.type === 'product' ? productById.get(overlay.id) : undefined;

  if (!isFilePreview && !['/', '/index.html'].includes(location.pathname)) return <NotFound />;
  return <>
    <a className="skip-link" href="#catalog">Перейти к каталогу</a>
    <Header count={totalCount} favorites={mode === 'favorites'} dark={dark} toggleTheme={toggleTheme} openCart={openCart} openFavorites={() => showCatalog(mode === 'favorites' ? 'all' : 'favorites')} />
    <main>
      <Hero openProduct={openProduct} />
      <Highlights />
      <CatalogView key={catalogReset} mode={mode} setMode={setMode} actions={{ favorites, openProduct, addProduct: id => add(newItem(id)), toggleFavorite }} />
      <Builder addCake={(cake: CakeConfig) => add(customItem(cake))} />
      <Editorial openProduct={openProduct} openGallery={index => setOverlay({ type: 'gallery', index })} showNew={() => showCatalog('new')} />
    </main>
    <Footer openCart={openCart} />
    {showTop && <a className="round back-top" href="#home" aria-label="Вернуться в начало"><ArrowUp size={19} /></a>}
    {product && <Dialog close={close}><ProductDetails key={product.id} product={product} favorite={favorites.includes(product.id)} toggleFavorite={() => toggleFavorite(product.id)} openRelated={openProduct} add={(quantity, variant) => { add(newItem(product.id, quantity, variant)); close(); }} /></Dialog>}
    {overlay?.type === 'cart' && <CartDrawer cart={cart} close={close} change={updateCount} clear={() => setCart([])} />}
    {overlay?.type === 'gallery' && <GalleryDialog index={overlay.index} setIndex={index => setOverlay({ type: 'gallery', index })} close={close} />}
    <div className="toast-region" aria-live="polite" aria-atomic="true"><AnimatePresence>{toast && <motion.div className="toast" initial={reduced ? false : { opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }}><Check size={18} /><span>{toast.text}</span>{toast.cart && <button className="text-button" onClick={openCart}>Корзина</button>}<button type="button" className="plain-icon" aria-label="Закрыть уведомление" onClick={() => setToast(null)}><X size={16} /></button></motion.div>}</AnimatePresence></div>
  </>;
}

const markStorefrontReady = startStartupLoader();
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><App /></MotionConfig>);
