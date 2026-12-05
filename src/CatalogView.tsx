import { useMemo, useState, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDown, Heart, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { allergens, categories, money, products, type Allergen, type Category, type Product } from './catalog';

export type CatalogMode = 'all' | 'new' | 'favorites';
type Sort = 'popular' | 'up' | 'down';
export type ProductActions = { openProduct: (id: string) => void; addProduct: (id: string) => void; toggleFavorite: (id: string) => void; favorites: string[] };

function tilt(event: MouseEvent<HTMLElement>) {
  if (!matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
  const { top, left, height, width } = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - left) / width - .5;
  const y = (event.clientY - top) / height - .5;
  event.currentTarget.style.setProperty('--tilt-x', `${-y * 5}deg`);
  event.currentTarget.style.setProperty('--tilt-y', `${x * 5}deg`);
}

function releaseTilt(event: MouseEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty('--tilt-x');
  event.currentTarget.style.removeProperty('--tilt-y');
}

export function ProductCard({ product, actions }: { product: Product; actions: ProductActions }) {
  const [loaded, setLoaded] = useState(false);
  const favorite = actions.favorites.includes(product.id);
  return <article className="product-card" onMouseMove={tilt} onMouseLeave={releaseTilt}>
    <div className={`product-media ${loaded ? 'loaded' : ''}`}>
      <button className="product-photo image-control" type="button" onClick={() => actions.openProduct(product.id)} aria-label={`Подробнее: ${product.name}`}>
        <img src={product.image} alt={product.name} loading="lazy" onLoad={() => setLoaded(true)} width="313" height="313" />
      </button>
      {product.badge && <span className={`product-badge ${product.badge === 'Новинка' ? 'is-new' : ''}`}>{product.badge}</span>}
      <button type="button" className={`favorite round ${favorite ? 'is-favorite' : ''}`} onClick={() => actions.toggleFavorite(product.id)} aria-pressed={favorite} aria-label={`${favorite ? 'Убрать из избранного' : 'Добавить в избранное'}: ${product.name}`}><Heart size={17} fill={favorite ? 'currentColor' : 'none'} /></button>
    </div>
    <div className="product-body">
      <h3><button type="button" onClick={() => actions.openProduct(product.id)}>{product.name}</button></h3>
      <p>{product.flavor}</p>
      <div className="product-bottom"><strong>{money(product.price)}</strong><button className="round add-button" type="button" onClick={() => actions.addProduct(product.id)} aria-label={`Добавить в корзину: ${product.name}`}><Plus size={19} strokeWidth={1.6} /></button></div>
    </div>
  </article>;
}

const priceLimit = 5000;
const PAGE = 8;
const normalize = (value: string) => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();

export function CatalogView({ mode, setMode, actions }: { mode: CatalogMode; setMode: (mode: CatalogMode) => void; actions: ProductActions }) {
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('popular');
  const [max, setMax] = useState(priceLimit);
  const [excluded, setExcluded] = useState<Allergen[]>([]);
  const [advanced, setAdvanced] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const reduced = useReducedMotion();
  const results = useMemo(() => {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    return products.filter(product => {
      if (mode === 'new' && product.badge !== 'Новинка' && product.badge !== 'Сезон') return false;
      if (mode === 'favorites' && !actions.favorites.includes(product.id)) return false;
      if (category !== 'all' && product.category !== category) return false;
      if (product.price > max || product.allergens.some(allergen => excluded.includes(allergen))) return false;
      return terms.every(term => normalize(`${product.name} ${product.ingredients}`).includes(term));
    }).sort((a, b) => sort === 'up' ? a.price - b.price : sort === 'down' ? b.price - a.price : b.popularity - a.popularity);
  }, [actions.favorites, category, excluded, max, mode, query, sort]);

  function reset() {
    setCategory('all'); setQuery(''); setMax(priceLimit); setExcluded([]); setSort('popular'); setLimit(PAGE); setMode('all');
  }

  const chooseMode = (next: CatalogMode) => { setMode(next); setCategory('all'); setLimit(PAGE); };
  const filterCount = excluded.length + Number(max < priceLimit);
  return <section className="catalog page-width" id="catalog" aria-labelledby="catalog-title">
    <div className="section-heading catalog-heading"><div><h2 id="catalog-title">Витрина <em>ателье</em></h2><p>Авторские торты, французская классика и подарочные наборы.</p></div>
      <div className="catalog-modes" aria-label="Разделы каталога">
        <button type="button" aria-pressed={mode === 'all'} onClick={() => chooseMode('all')}>Все десерты</button>
        <button type="button" aria-pressed={mode === 'new'} onClick={() => chooseMode('new')}>Новинки</button>
        <button type="button" aria-label="Показать избранное" aria-pressed={mode === 'favorites'} onClick={() => chooseMode('favorites')}><Heart size={17} fill={mode === 'favorites' ? 'currentColor' : 'none'} /></button>
      </div>
    </div>
    <div className="catalog-tools">
      <label className="catalog-search"><Search size={19} /><input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(PAGE); }} placeholder="Поиск по названию или составу" aria-label="Поиск по названию или составу" />{query && <button type="button" className="plain-icon" aria-label="Очистить поиск" onClick={() => { setQuery(''); setLimit(PAGE); }}><X size={17} /></button>}</label>
      <label className="catalog-sort"><span className="sr-only">Сортировка</span><select value={sort} onChange={event => { setSort(event.target.value as Sort); setLimit(PAGE); }}><option value="popular">По популярности</option><option value="up">Сначала дешевле</option><option value="down">Сначала дороже</option></select></label>
      <button className="filter-toggle" type="button" aria-expanded={advanced} aria-controls="advanced-filters" onClick={() => setAdvanced(!advanced)}><SlidersHorizontal size={17} /> Фильтры{filterCount > 0 && <span>{filterCount}</span>}</button>
    </div>
    <AnimatePresence>{advanced && <motion.div id="advanced-filters" className="advanced-filters" initial={reduced ? false : { opacity: 0, y: -7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <label className="price-filter"><span>Цена до <strong>{money(max)}</strong></span><input type="range" min="250" max={priceLimit} step="50" value={max} onChange={event => { setMax(Number(event.target.value)); setLimit(PAGE); }} /></label>
      <fieldset><legend>Исключить указанные аллергены</legend><div className="check-list">{(Object.entries(allergens) as [Allergen, string][]).map(([id, name]) => <label key={id}><input type="checkbox" checked={excluded.includes(id)} onChange={event => { setLimit(PAGE); setExcluded(list => event.target.checked ? [...list, id] : list.filter(value => value !== id)); }} />{name}</label>)}</div></fieldset>
      <button type="button" className="text-button" onClick={reset}>Сбросить</button>
    </motion.div>}</AnimatePresence>
    <div className="category-strip" aria-label="Категории десертов">
      <button type="button" aria-pressed={category === 'all'} onClick={() => { setCategory('all'); setLimit(PAGE); }}>Все</button>
      {categories.map(group => <button key={group.id} type="button" aria-pressed={group.id === category} onClick={() => { setCategory(group.id); setLimit(PAGE); }}>{group.name}</button>)}
    </div>
    <p className="results-count" role="status">{results.length} {results.length % 10 === 1 && results.length !== 11 ? 'позиция' : [2, 3, 4].includes(results.length % 10) && ![12, 13, 14].includes(results.length) ? 'позиции' : 'позиций'} в каталоге</p>
    {results.length === 0 ? <div className="catalog-empty">{mode === 'favorites' ? <Heart /> : <Search />}<h3>{mode === 'favorites' && !actions.favorites.length ? 'Здесь будут ваши любимые десерты' : 'Десерты не найдены'}</h3><p>{mode === 'favorites' && !actions.favorites.length ? 'Нажмите на сердечко в карточке, чтобы сохранить десерт.' : 'Попробуйте изменить запрос или сбросить фильтры.'}</p><button className="button button-filled" type="button" onClick={reset}>Показать все десерты</button></div> : <>
      <motion.div className="product-grid" key={`${category}:${mode}:${sort}`} initial={reduced ? false : { opacity: .7, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3 }}>
        {results.slice(0, limit).map(product => <ProductCard key={product.id} product={product} actions={actions} />)}
      </motion.div>
      {results.length > limit && <div className="more-products"><button type="button" className="button button-outline" onClick={() => setLimit(value => value + PAGE)}>Показать ещё <ArrowDown size={16} /></button></div>}
    </>}
  </section>;
}
