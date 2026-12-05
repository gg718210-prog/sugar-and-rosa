import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, CakeSlice, ChevronDown, ChevronLeft, ChevronRight, Clock3, Cookie, Flower2, Gift, Heart, Menu, Moon, PackageCheck, Sparkles, Sun, Truck, X } from 'lucide-react';
import { certificateId, imagePath, isFilePreview, productById } from './catalog';
import { orderHours } from './shop';

export const links = [
  ['home', 'Главная'], ['catalog', 'Каталог'], ['atelier', 'Конструктор'], ['story', 'О нас'], ['contacts', 'Доставка'],
] as const;

export function Brand({ footer = false }: { footer?: boolean }) {
  return <a className={`brand ${footer ? 'brand-footer' : ''}`} href="#home" aria-label="Сахар и Роза — на главную">
    <Flower2 className="brand-mark" aria-hidden="true" strokeWidth={1.3} />
    <span><strong>Сахар и Роза</strong><small>КОНДИТЕРСКОЕ АТЕЛЬЕ</small></span>
  </a>;
}

export function Header({ count, favorites, dark, toggleTheme, openCart, openFavorites }: {
  count: number; favorites: boolean; dark: boolean; toggleTheme: (event: MouseEvent<HTMLButtonElement>) => void; openCart: () => void; openFavorites: () => void;
}) {
  const [shrink, setShrink] = useState(false);
  const [active, setActive] = useState('home');
  const [menu, setMenu] = useState(false);
  const reduced = useReducedMotion();
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      setShrink(window.scrollY > 50);
      const current = [...links].reverse().find(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 200);
      setActive(current?.[0] ?? 'home');
      ticking = false;
    };
    const scroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    update();
    window.addEventListener('scroll', scroll, { passive: true });
    return () => window.removeEventListener('scroll', scroll);
  }, []);

  const moveGlint = (event: MouseEvent<HTMLElement>) => {
    if (reduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--glint', `${100 * (event.clientX - rect.left) / rect.width}%`);
  };

  return <header className={`site-header ${shrink ? 'scrolled' : ''}`} onKeyDown={event => {
    if (event.key === 'Escape' && menu) { setMenu(false); menuButton.current?.focus(); }
  }}>
    {!isFilePreview && <svg className="glass-defs" aria-hidden="true" width="0" height="0"><defs><filter id="glass-refract" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feImage href={imagePath('glass-map.png')} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
      <feDisplacementMap in="SourceGraphic" in2="map" scale="18" xChannelSelector="R" yChannelSelector="G" />
    </filter></defs></svg>}
    <div className="header-inner">
      <Brand />
      <nav className="glass nav-desktop" style={isFilePreview ? { backdropFilter: 'blur(15px) saturate(1.4)' } : undefined} aria-label="Основная навигация" onMouseMove={moveGlint}>
        {links.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}>
          {active === id && <motion.span className="nav-current" layoutId="nav-current" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 32 }} />}
          <span>{label}</span>
        </a>)}
      </nav>
      <div className="header-actions">
        <button className="glass header-icon theme-toggle" type="button" onClick={toggleTheme} aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}>{dark ? <Sun /> : <Moon />}</button>
        <button className="glass header-icon favorites-toggle" type="button" onClick={openFavorites} aria-label="Избранное" aria-pressed={favorites}><Heart fill={favorites ? 'currentColor' : 'none'} /></button>
        <button className="glass header-icon cart-toggle" type="button" onClick={openCart} aria-label={`Корзина, товаров: ${count}`}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l1.5 13h-17L5 8Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>
          <motion.span className="cart-count" key={count} initial={reduced ? false : { scale: .5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 470, damping: 20 }}>{count}</motion.span>
        </button>
        <button ref={menuButton} className="glass header-icon mobile-toggle" type="button" aria-label={menu ? 'Закрыть меню' : 'Открыть меню'} aria-controls="mobile-menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
      </div>
    </div>
    <AnimatePresence>{menu && <motion.nav className="mobile-menu glass" id="mobile-menu" aria-label="Мобильная навигация" initial={reduced ? false : { y: -8, opacity: 0, scale: .97 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -5 }}>
      {links.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)} aria-current={active === id ? 'location' : undefined}>{label}</a>)}
      <button onClick={() => { openFavorites(); setMenu(false); }}><Heart size={18} /> Избранное</button>
      <button type="button" onClick={toggleTheme}>{dark ? <Sun size={18} /> : <Moon size={18} />}{dark ? 'Светлая тема' : 'Тёмная тема'}</button>
    </motion.nav>}</AnimatePresence>
  </header>;
}

function magnet(event: MouseEvent<HTMLElement>) {
  if (!matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--mx', `${(event.clientX - bounds.left - bounds.width / 2) * .12}px`);
  event.currentTarget.style.setProperty('--my', `${(event.clientY - bounds.top - bounds.height / 2) * .16}px`);
}

export function releaseMagnet(event: MouseEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty('--mx');
  event.currentTarget.style.removeProperty('--my');
}

export function Hero({ openProduct }: { openProduct: (id: string) => void }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 75]);
  return <section className="hero" id="home" ref={ref} aria-labelledby="hero-title">
    <motion.div className="hero-picture" style={reduced ? undefined : { y }}>
      <motion.img className="hero-image" src={imagePath('hero.jpg')} alt="Башня из малиновых макаронс со свежими ягодами и лепестками розы" fetchPriority="high" width="1774" height="887"
        initial={reduced ? false : { scale: 1.07, opacity: .35 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 1.45, ease: [0.2, 0.65, 0.2, 1] }} />
    </motion.div>
    <div className="hero-shading" aria-hidden="true" />
    <div className="hero-layout page-width">
      <div className="hero-title-wrap"><motion.h1 id="hero-title" initial={reduced ? false : { y: '85%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: .88, delay: .07, ease: [0.16, 1, 0.3, 1] }}>Сахар <em>и</em> Роза</motion.h1></div>
      <motion.div className="hero-copy" initial={reduced ? false : { opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .23, duration: .68 }}>
        <h2>Десерты для<br /> красивых поводов</h2>
        <p>Французская классика, авторские вкусы и торты по вашим эскизам.</p>
        <div className="hero-ctas">
          <a className="button hero-primary magnet" href="#catalog" onMouseMove={magnet} onMouseLeave={releaseMagnet}>Смотреть каталог <ArrowUpRight size={17} /></a>
          <a className="hero-link" href="#atelier">Заказать торт <ArrowRight size={16} /></a>
        </div>
      </motion.div>
      <motion.aside className="hero-feature" initial={reduced ? false : { opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .4, duration: .65 }}>
        <button type="button" onClick={() => openProduct('p17')} className="feature-image" aria-label="Открыть карточку макаронс Малина и роза"><img src={imagePath('p17.jpg')} width="54" height="54" alt="" /><ArrowUpRight size={14} /></button>
        <small>ФИРМЕННЫЙ ВКУС</small>
        <p>Малина<br /><em>и роза</em></p>
        <span>Миндальное печенье<br />с нежным ганашем</span>
      </motion.aside>
      <a className="hero-scroll" href="#catalog" aria-label="К каталогу"><ArrowDown size={19} /></a>
      <span className="hero-caption">ФРАНЦУЗСКАЯ КОНДИТЕРСКАЯ</span>
    </div>
  </section>;
}

export function Highlights() {
  return <div className="highlights"><div className="page-width highlights-inner">
    <div><CakeSlice /><span>Торты по вашему эскизу</span></div>
    <div><Cookie /><span>14 категорий десертов</span></div>
    <div><Gift /><span>Подарочные наборы</span></div>
  </div></div>;
}

export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: .68, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .16 }} transition={{ duration: .65, ease: [0.16, 1, 0.3, 1] }}>{children}</motion.div>;
}

export const galleryIds = ['p25', 'p04', 'p45', 'p52', 'p41', 'p13'];

const questions = [
  ['За сколько дней можно заказать десерт?', 'Для десертов из каталога можно выбрать дату начиная с завтрашнего дня. Индивидуальный торт доступен минимум через три дня.'],
  ['Где узнать состав и аллергены?', 'Откройте карточку товара. В ней есть состав, условия хранения и заявленные аллергены. Фильтр каталога исключает позиции с выбранными аллергенами по демонстрационным данным.'],
  ['Как работает доставка?', 'Выберите доставку в корзине и укажите адрес и время получения. В демонстрационной версии доставка по Омску стоит 490 ₽, от 5 500 ₽ после скидки — бесплатно.'],
  ['Можно ли добавить надпись на торт?', 'Да. В конструкторе можно ввести до 35 символов и сразу увидеть текст на эскизе. Надпись стоит 200 ₽.'],
  ['Что происходит после оформления?', 'Сайт выдаёт номер заявки. Если бот ателье настроен, он получает детали заказа и выбранный способ связи. Оплата на сайте пока недоступна.'],
];

const reviews = [
  ['Малиновое облако', 'Малина с лёгкой кислинкой, и крем совсем не тяжёлый. На столе торт выглядел так красиво, что резать начали только после целой фотосессии.'],
  ['Малина и роза', 'Хрустящая корочка, а внутри очень нежно. Роза ощущается в послевкусии и хорошо сочетается с малиной.'],
  ['Фисташковый эклер', 'В начинке выраженный вкус фисташки, а глазурь не перебивает его сладостью.'],
];

export function Editorial({ openProduct, openGallery, showNew }: { openProduct: (id: string) => void; openGallery: (index: number) => void; showNew: () => void }) {
  const [review, setReview] = useState(0);
  const newProduct = productById.get('p41')!;
  return <>
    <section className="season page-width" id="season" aria-labelledby="season-title"><Reveal className="season-grid">
      <div className="season-copy"><Sparkles size={25} strokeWidth={1.25} /><h2 id="season-title">Сезон<br /><em>малины</em></h2><p>Кислинка свежей ягоды, розовая глазурь и лёгкие муссы. Собрали малиновые вкусы в сезонной коллекции.</p><button className="button button-filled" onClick={showNew}>Смотреть новинки <ArrowUpRight size={17} /></button></div>
      <button className="season-image image-control" onClick={() => openProduct(newProduct.id)}><img src={newProduct.image} alt={newProduct.name} loading="lazy" width="313" height="313" /><span>Малиновая сфера <ArrowUpRight size={17} /></span></button>
    </Reveal></section>
    <section className="gift-band page-width" aria-label="Акции и сертификаты">
      <div><Gift /><span><strong>Подарочный сертификат</strong><small>На 2 000, 3 000 или 5 000 ₽</small></span><button onClick={() => openProduct(certificateId)} className="text-button">Выбрать <ArrowUpRight size={16} /></button></div>
      <div><Sparkles /><span><strong>−10% на заказ</strong><small>Демонстрационный промокод ROSE10</small></span><a href="#catalog" className="text-button">К десертам <ArrowUpRight size={16} /></a></div>
    </section>
    <section className="story page-width" id="story" aria-labelledby="story-title"><Reveal className="story-grid">
      <button className="story-image image-control" onClick={() => openGallery(0)} aria-label="Открыть фотогалерею"><img src={imagePath('p25.jpg')} alt="Тарталетка с малиной в песочной корзинке" loading="lazy" width="313" height="313" /></button>
      <div><h2 id="story-title">Как появилось<br /><em>ателье</em></h2><p>«Сахар и Роза» началась с идеи, что у французского десерта может быть очень личный повод. Макаронс к воскресному чаю, торт с надписью, понятной только двоим, или коробка эклеров на новоселье.</p><p>В основе меню — французская классика. В ней есть место ярким ягодным начинкам, ореховому пралине и чуть солёной карамели.</p><a className="text-button" href="#gallery">Посмотреть галерею <ArrowUpRight size={17} /></a></div>
    </Reveal></section>
    <section className="review-section" aria-labelledby="reviews-title"><div className="page-width review-grid"><div><h2 id="reviews-title">Отзывы</h2><p className="muted">Примеры отзывов для демонстрации сайта</p></div><div>
      <figure className="review" key={review}><blockquote>«{reviews[review][1]}»</blockquote><figcaption>{reviews[review][0]}</figcaption></figure>
      <div className="gallery-controls"><button className="round" type="button" aria-label="Предыдущий отзыв" onClick={() => setReview((review + reviews.length - 1) % reviews.length)}><ChevronLeft size={18} /></button><button className="round" type="button" aria-label="Следующий отзыв" onClick={() => setReview((review + 1) % reviews.length)}><ChevronRight size={18} /></button></div>
    </div></div></section>
    <section id="gallery" className="gallery page-width" aria-labelledby="gallery-title"><h2 id="gallery-title">Фотогалерея</h2><div className="gallery-grid">{galleryIds.map((id, i) => { const product = productById.get(id)!; return <button key={id} className="image-control" type="button" onClick={() => openGallery(i)} aria-label={`Увеличить: ${product.name}`}><img src={product.image} alt={product.name} loading="lazy" width="313" height="313" /></button>; })}</div></section>
    <section className="faq page-width" id="faq" aria-labelledby="faq-title"><div><h2 id="faq-title">Частые<br /><em>вопросы</em></h2></div><div className="faq-list">{questions.map(([question, answer]) => <details key={question}><summary>{question}<ChevronDown size={20} /></summary><p>{answer}</p></details>)}</div></section>
    <section className="contact-section" id="contacts" aria-labelledby="contact-title"><div className="page-width contact-grid"><div><h2 id="contact-title">Доставка<br /><em>и самовывоз</em></h2><p>Омск · демонстрационные условия получения</p></div><div><Truck /><h3>Доставка</h3><p>490 ₽ по городу. Бесплатно при сумме заказа от 5 500 ₽ после скидки. Адрес и время можно указать при оформлении.</p></div><div><PackageCheck /><h3>Самовывоз</h3><p>Бесплатно, в выбранное время с {orderHours.open} до {orderHours.close}. Адрес выдачи и контакты появятся при подключении кондитерской.</p></div></div></section>
  </>;
}

export function Footer({ openCart }: { openCart: () => void }) {
  return <footer className="footer"><div className="page-width">
    <div className="footer-main"><div><Brand footer /><p>Авторские торты и французские десерты.</p></div><div><h2>Ателье</h2><a href="#catalog">Каталог</a><a href="#atelier">Индивидуальный торт</a><a href="#story">История ателье</a></div><div><h2>Покупателям</h2><a href="#contacts">Доставка и самовывоз</a><a href="#faq">Частые вопросы</a><button type="button" onClick={openCart}>Корзина</button></div><div><Clock3 size={21} /><p>Часы получения<br />{orderHours.open}–{orderHours.close}</p></div></div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Сахар и Роза</span><span>Демонстрационная витрина · изображения десертов созданы с ИИ</span><a href="#home" aria-label="Вернуться наверх">Наверх <ArrowUpRight size={16} /></a></div>
  </div></footer>;
}

export function NotFound() {
  return <main className="not-found"><Flower2 size={54} strokeWidth={1.1} /><p>Ошибка 404</p><h1>Страница потерялась</h1><a className="button button-filled" href="/"><ArrowLeft size={17} /> На главную</a></main>;
}
