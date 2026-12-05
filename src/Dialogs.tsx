import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Gift, Heart, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { allergens, categories, certificateId, imagePath, money, optionsFor, productById, products, type Product } from './catalog';
import { blankCustomer, builderOptions, customerErrors, dateFromToday, formatPhone, minimumDate, normalizeTelegram, orderHours, phoneExample, promoRate, resolveItem, shortDate, totals, type CartItem, type Customer, type Delivery } from './shop';
import { galleryIds } from './Storefront';

export function Dialog({ children, close, type = 'product', onKey }: { children: ReactNode; close: () => void; type?: 'product' | 'drawer' | 'gallery'; onKey?: (key: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.showModal();
    return () => { dialog?.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className={`dialog dialog-${type}`} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }} onKeyDown={event => onKey?.(event.key)}>
    <motion.div className="dialog-inner" initial={reduced ? false : type === 'drawer' ? { x: '100%' } : { opacity: 0, scale: .97, y: 12 }} animate={{ x: 0, opacity: 1, scale: 1, y: 0 }} transition={type === 'drawer' ? { type: 'spring', stiffness: 350, damping: 36 } : { duration: .22 }}>
      <button className="round dialog-close" type="button" aria-label="Закрыть окно" onClick={close}><X size={21} /></button>
      {children}
    </motion.div>
  </dialog>;
}

function Stepper({ amount, setAmount, remove = false }: { amount: number; setAmount: (amount: number) => void; remove?: boolean }) {
  return <div className="stepper" aria-label="Количество">
    <button type="button" aria-label="Уменьшить количество" disabled={amount <= 1 && !remove} onClick={() => setAmount(amount - 1)}><Minus size={16} /></button><output aria-label="Количество">{amount}</output><button type="button" aria-label="Увеличить количество" disabled={amount >= 20} onClick={() => setAmount(amount + 1)}><Plus size={16} /></button>
  </div>;
}

export function ProductDetails({ product, add, favorite, toggleFavorite, openRelated }: { product: Product; add: (count: number, variant: string) => void; favorite: boolean; toggleFavorite: () => void; openRelated: (id: string) => void }) {
  const [count, setCount] = useState(1);
  const [option, setOption] = useState(0);
  const [image, setImage] = useState(product.image);
  const options = optionsFor(product);
  const current = options[option];
  const isCertificate = product.id === certificateId;
  const group = categories.find(category => category.id === product.category)!;
  const [protein, fat, carbs] = product.macros;
  const energy = Math.round((protein * 4 + fat * 9 + carbs * 4) / 5) * 5;
  const related = products.filter(value => value.id !== product.id && value.category === product.category).slice(0, 3);
  const pictures = product.id === 'p17' ? [product.image, imagePath('hero.jpg')] : [product.image];
  return <div className="detail-wrapper">
    <div className="detail-grid">
      <div className="detail-media"><img className="detail-primary" src={image} alt={product.name} width="313" height="313" />{pictures.length > 1 && <div className="detail-thumbs">{pictures.map((src, index) => <button key={src} className="image-control" type="button" aria-label={`Фото ${index + 1}`} aria-pressed={src === image} onClick={() => setImage(src)}><img src={src} alt="" width="64" height="64" /></button>)}</div>}</div>
      <div className="detail-info">
        <p className="detail-category">{group.name}</p><h2 id="dialog-title">{product.name}</h2><p>{product.flavor}</p>
        <strong className="detail-price">{money(current.price)}</strong>
        {options.length > 1 && <fieldset><legend>{isCertificate ? 'Номинал' : 'Вес торта'}</legend><div className="choice-row">{options.map(({ id, label }, index) => <label key={id}><input type="radio" name="product-variant" checked={option === index} onChange={() => setOption(index)} /><span>{label}</span></label>)}</div></fieldset>}
        <div className="detail-actions"><Stepper amount={count} setAmount={setCount} /><button className="button button-filled" type="button" onClick={() => add(count, current.id)}>В корзину</button><button type="button" className={`round ${favorite ? 'is-favorite' : ''}`} aria-label={favorite ? 'Убрать из избранного' : 'Добавить в избранное'} aria-pressed={favorite} onClick={toggleFavorite}><Heart size={20} fill={favorite ? 'currentColor' : 'none'} /></button></div>
        {isCertificate ? <p className="muted">Выберите номинал и укажите электронную почту при оформлении заявки. Выпуск сертификатов доступен после подключения ателье.</p> : <>
          <dl className="detail-facts">
            <div><dt>{product.unit === 'мл' ? 'Объём' : 'Вес'}</dt><dd>{product.category === 'cakes' ? current.label : `${product.weight} ${product.unit}`}</dd></div>
            <div><dt>Срок хранения</dt><dd>{product.days} {product.days === 1 ? 'день' : product.days < 5 ? 'дня' : 'дней'}</dd></div>
            <div><dt>Аллергены</dt><dd>{product.allergens.map(id => allergens[id]).join(', ') || 'В указанном составе отсутствуют'}</dd></div>
            <div><dt>Хранение</dt><dd>{product.storage}</dd></div>
          </dl>
          <details className="detail-composition" open><summary>Состав и пищевая ценность</summary><p>{product.ingredients}.</p><p><strong>На 100 {product.unit}</strong> · ~{energy} ккал · Б {protein} г / Ж {fat} г / У {carbs} г</p></details>
          <p className="product-note">Изображение и характеристики демонстрационные. Состав и пищевая ценность требуют подтверждения производителя.</p>
        </>}
      </div>
    </div>
    <div className="detail-related"><h3>Вам может понравиться</h3><div>{related.map(item => <button key={item.id} type="button" onClick={() => openRelated(item.id)}><img loading="lazy" src={item.image} alt="" width="54" height="54" /><span>{item.name}<small>{money(item.price)}</small></span></button>)}</div></div>
  </div>;
}

export function GalleryDialog({ index, setIndex, close }: { index: number; setIndex: (i: number) => void; close: () => void }) {
  const product = productById.get(galleryIds[index])!;
  const next = (delta: number) => setIndex((index + delta + galleryIds.length) % galleryIds.length);
  return <Dialog type="gallery" close={close} onKey={key => { if (key === 'ArrowLeft') next(-1); if (key === 'ArrowRight') next(1); }}>
    <img className="gallery-large" src={product.image} alt={product.name} width="313" height="313" />
    <div className="gallery-bar"><button type="button" className="round" onClick={() => next(-1)} aria-label="Предыдущее фото"><ChevronLeft size={21} /></button><h2 id="dialog-title" aria-live="polite">{product.name} <small>{index + 1} / {galleryIds.length}</small></h2><button type="button" className="round" onClick={() => next(1)} aria-label="Следующее фото"><ChevronRight size={21} /></button></div>
  </Dialog>;
}

const contactOptions = [{ id: 'phone', label: 'По телефону' }, { id: 'telegram', label: 'Через Telegram' }] as const;
const orderEndpoint = import.meta.env.VITE_ORDER_API_URL?.trim() || 'https://sugar-rose-telegram.sugar-and-rose.workers.dev/api/orders';
const fields = [
  { field: 'name', label: 'Имя', type: 'text', autoComplete: 'given-name', max: 70 },
  { field: 'phone', label: 'Телефон', type: 'tel', autoComplete: 'tel', max: 28 },
  { field: 'telegram', label: 'Имя пользователя Telegram', type: 'text', autoComplete: 'off', max: 33 },
  { field: 'email', label: 'Электронная почта', type: 'email', autoComplete: 'email', max: 150 },
] as const;

export function CartDrawer({ cart, close, change, clear }: { cart: CartItem[]; close: () => void; change: (key: string, count: number) => void; clear: () => void }) {
  const [method, setMethod] = useState<Delivery>('pickup');
  const [promo, setPromo] = useState('');
  const [applied, setApplied] = useState('');
  const [promoMessage, setPromoMessage] = useState('');
  const [checkout, setCheckout] = useState(false);
  const [customer, setCustomer] = useState(() => ({ ...blankCustomer, date: cart.find(item => item.cake)?.cake?.date ?? minimumDate(cart) }));
  const [validation, setValidation] = useState<ReturnType<typeof customerErrors>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState('');
  const prices = totals(cart, applied, method);
  const certificate = cart.some(item => item.id === certificateId);
  const visibleFields = fields.filter(({ field }) => field === 'name' || (field === 'email' ? certificate : field === customer.contactMethod));

  function updateField<Key extends keyof Customer>(key: Key, value: Customer[Key]) {
    setCustomer(previous => ({ ...previous, [key]: value }));
    setValidation(previous => ({ ...previous, [key]: undefined }));
  }

  function updatePhone(input: HTMLInputElement) {
    const raw = input.value;
    const formatted = formatPhone(raw);
    const caret = input.selectionStart ?? raw.length;
    updateField('phone', formatted);
    if (raw === formatted || caret === raw.length) return;

    const positions = [...formatted.matchAll(/\d/g)];
    const added = Math.max(0, positions.length - raw.replace(/\D/g, '').length);
    const preceding = raw.slice(0, caret).replace(/\D/g, '').length;
    const digit = positions[preceding + added - 1];
    const nextCaret = digit ? digit.index + 1 : 0;
    requestAnimationFrame(() => {
      if (document.activeElement === input && input.value === formatted) input.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function updateTelegram(input: HTMLInputElement) {
    const raw = input.value;
    const value = raw.trim();
    const username = value.replace(/^@+/, '');
    const formatted = value ? `@${username}` : '';
    const caret = input.selectionStart ?? raw.length;
    updateField('telegram', formatted);
    if (raw === formatted || caret === raw.length) return;

    const prefixLength = raw.length - raw.trimStart().length + value.length - username.length;
    const nextCaret = Math.min(formatted.length, 1 + Math.max(0, caret - prefixLength));
    requestAnimationFrame(() => {
      if (document.activeElement === input && input.value === formatted) input.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function applyPromo(event: FormEvent) {
    event.preventDefault();
    if (!promoRate(promo)) { setApplied(''); setPromoMessage('Введите промокод ROSE10 для скидки.'); return; }
    setApplied(promo.trim().toUpperCase()); setPromoMessage('Промокод применён.');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSendError('');
    const errors = customerErrors(customer, method, cart);
    setValidation(errors);
    const first = Object.keys(errors)[0];
    if (first) { document.getElementById(`order-${first}`)?.focus(); return; }

    const items = cart.flatMap(item => {
      const info = resolveItem(item)!;
      const line = `• ${info.name} (${info.details}) × ${item.count} — ${money(info.price * item.count)}`;
      const cake = item.cake;
      if (!cake) return [line];
      return [
        line,
        `  Бисквит, начинка и крем — ${builderOptions.sponge[cake.sponge].label} / ${builderOptions.filling[cake.filling].label} / ${builderOptions.cream[cake.cream].label}`,
        `  Цвет и декор — ${builderOptions.color[cake.color].label} / ${builderOptions.decoration[cake.decoration].label}`,
        ...(cake.inscription ? [`  Надпись — ${cake.inscription}`] : []),
      ];
    });

    const text = [
      'Заявка · Сахар и Роза', '',
      method === 'delivery' ? 'Получение — доставка' : 'Получение — самовывоз',
      `Дата и время — ${shortDate(customer.date)}, ${customer.time}`,
      `Имя — ${customer.name.trim()}`,
      customer.contactMethod === 'telegram' ? `Telegram — ${normalizeTelegram(customer.telegram)}` : `Телефон — ${customer.phone.trim()}`,
      ...(certificate ? [`Электронная почта — ${customer.email.trim()}`] : []),
      ...(method === 'delivery' ? [`Адрес — ${customer.address.trim()}`] : []),
      ...(customer.comment.trim() ? [`Комментарий — ${customer.comment.trim()}`] : []),
      '', ...items, '',
      `Товары — ${money(prices.subtotal)}`,
      ...(prices.discount ? [`Скидка ${applied} — ${money(prices.discount)}`] : []),
      ...(method === 'delivery' ? [`Доставка — ${prices.delivery ? money(prices.delivery) : 'бесплатно'}`] : []),
      `Итого — ${money(prices.total)}`,
    ].join('\n');

    if (text.length > 4096) {
      setSendError('Заявка слишком длинная для одного сообщения. Разделите товары на несколько заявок.');
      return;
    }

    setSending(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(orderEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      if (response.status === 429) {
        setSendError('Слишком много попыток. Попробуйте через минуту.');
        return;
      }
      if (!response.ok || (await response.json()).ok !== true) {
        throw new Error('Unconfirmed Telegram delivery');
      }
      setSent(true);
      clear();
    } catch {
      setSendError('Не удалось подтвердить отправку. Данные заявки остались в форме.');
    } finally {
      window.clearTimeout(timeout);
      setSending(false);
    }
  }

  const relatedError = (key: keyof Customer) => validation[key] && <small className="form-error" id={`error-${key}`}>{validation[key]}</small>;
  const describedBy = (key: keyof Customer) => validation[key] ? `error-${key}` : undefined;
  const sum = <div className="cart-sums"><div><span>Товары</span><strong>{money(prices.subtotal)}</strong></div>{prices.discount > 0 && <div><span>Скидка {applied}</span><strong>−{money(prices.discount)}</strong></div>}<div><span>{method === 'delivery' ? 'Доставка' : 'Самовывоз'}</span><strong>{prices.delivery ? money(prices.delivery) : 'Бесплатно'}</strong></div><div className="cart-total"><span>Итого</span><strong>{money(prices.total)}</strong></div></div>;

  return <Dialog type="drawer" close={sending ? () => undefined : close}>
    <div className="cart-drawer-content">
      <h2 id="dialog-title">{sent ? 'Заявка отправлена' : checkout ? 'Оформление' : 'Корзина'}</h2>
      {sent ? <div className="cart-empty">
        <p role="status">Ателье получило заявку в Telegram.</p>
        <button className="button button-filled" type="button" onClick={close}>Продолжить покупки</button>
      </div> : !cart.length ? <div className="cart-empty"><ShoppingBag size={42} strokeWidth={1.2} /><h3>Корзина пока пуста</h3><p>Добавьте десерт из каталога или соберите индивидуальный торт.</p><a className="button button-filled" href="#catalog" onClick={close}>К каталогу</a></div> : <>
        {!checkout ? <>
          <ul className="cart-lines">{cart.map(item => {
            const info = resolveItem(item)!;
            return <li key={item.key}><img src={info.image} alt="" width="78" height="78" /><div><h3>{info.name}</h3>{info.details && <small>{info.details}</small>}{item.cake && <small>{shortDate(item.cake.date)}</small>}<div><Stepper amount={item.count} setAmount={count => change(item.key, count)} remove /><strong>{money(info.price * item.count)}</strong></div></div><button type="button" className="plain-icon" aria-label={`Удалить: ${info.name}`} onClick={() => change(item.key, 0)}><Trash2 size={17} /></button></li>;
          })}</ul>
          <form className="promo" onSubmit={applyPromo}><label><Gift size={18} /><input type="text" placeholder="Промокод" aria-label="Промокод" value={promo} maxLength={30} onChange={event => { setPromo(event.target.value); setPromoMessage(''); }} /></label><button className="button button-outline" type="submit">Применить</button></form>{promoMessage && <p className="promo-message" role="status">{promoMessage}</p>}
          {sum}<button type="button" className="button button-filled checkout-button" onClick={() => setCheckout(true)}>Оформить заявку <ArrowRight size={18} /></button>
        </> : <>
          <button type="button" className="text-button back-to-cart" disabled={sending} onClick={() => setCheckout(false)}><ArrowLeft size={17} /> К корзине</button>
          <form className="checkout-form" noValidate onSubmit={submit}>
            <fieldset><legend>Способ получения</legend><div className="choice-row">{(['pickup', 'delivery'] as const).map(value => <label key={value}><input type="radio" name="delivery" checked={method === value} onChange={() => setMethod(value)} /><span>{value === 'pickup' ? 'Самовывоз' : 'Доставка'}</span></label>)}</div></fieldset>
            <fieldset><legend>Как с вами связаться?</legend><div className="choice-row">{contactOptions.map(({ id, label }) => <label key={id}><input type="radio" name="contact-method" checked={customer.contactMethod === id} onChange={() => updateField('contactMethod', id)} /><span>{label}</span></label>)}</div></fieldset>
            {visibleFields.map(({ field, label, type, autoComplete, max }) => <label key={field}>{label}
              <input id={`order-${field}`} type={type} autoComplete={autoComplete} maxLength={max} value={customer[field]} placeholder={field === 'phone' ? phoneExample : field === 'telegram' ? '@username' : undefined} autoCapitalize={field === 'telegram' ? 'none' : undefined} spellCheck={field === 'telegram' ? false : undefined} onChange={event => {
                if (field === 'phone') updatePhone(event.currentTarget);
                else if (field === 'telegram') updateTelegram(event.currentTarget);
                else updateField(field, event.currentTarget.value);
              }} aria-invalid={Boolean(validation[field])} aria-describedby={describedBy(field)} />
              {relatedError(field)}
            </label>)}
            {method === 'delivery' && <label>Адрес доставки в Омске<input id="order-address" autoComplete="street-address" value={customer.address} maxLength={200} onChange={event => updateField('address', event.target.value)} aria-invalid={Boolean(validation.address)} aria-describedby={describedBy('address')} />{relatedError('address')}</label>}
            <div className="checkout-dates">
              <label>Дата<input id="order-date" type="date" min={minimumDate(cart)} max={dateFromToday(60)} value={customer.date} onChange={event => updateField('date', event.target.value)} aria-invalid={Boolean(validation.date)} aria-describedby={describedBy('date')} />{relatedError('date')}</label>
              <label>Время получения
                <input id="order-time" type="time" min={orderHours.open} max={orderHours.close} step={60} required value={customer.time} onChange={event => updateField('time', event.target.value)} aria-invalid={Boolean(validation.time)} aria-describedby={describedBy('time') ?? 'order-time-hours'} />
                {relatedError('time') || <small className="muted" id="order-time-hours">{orderHours.open}–{orderHours.close}</small>}
              </label>
            </div>
            <label>Комментарий к заказу<textarea id="order-comment" value={customer.comment} maxLength={500} onChange={event => updateField('comment', event.target.value)} rows={2} /></label>
            {sum}
            {sendError && <p className="form-error" role="alert">{sendError}</p>}
            <button type="submit" className="button button-filled checkout-button" disabled={sending}>{sending ? 'Отправляем заявку…' : 'Подготовить заявку'}</button>
          </form>
        </>}
      </>}
    </div>
  </Dialog>;
}
