import { certificateId, imagePath, optionsFor, productById } from './catalog.ts';

export const builderOptions = {
  weight: [{ label: '1 кг', price: 2400 }, { label: '1,5 кг', price: 3500 }, { label: '2 кг', price: 4600 }, { label: '3 кг', price: 6600 }],
  shape: [{ label: 'Круг', price: 0 }, { label: 'Сердце', price: 450 }, { label: 'Квадрат', price: 350 }],
  sponge: [{ label: 'Ванильный', price: 0 }, { label: 'Шоколадный', price: 100 }, { label: 'Фисташковый', price: 450 }],
  filling: [{ label: 'Малина', price: 150 }, { label: 'Вишня', price: 200 }, { label: 'Солёная карамель', price: 250 }, { label: 'Клубника', price: 190 }],
  cream: [{ label: 'Сливочный сыр', price: 0 }, { label: 'Белый ганаш', price: 300 }, { label: 'Шоколадный ганаш', price: 350 }],
  color: [{ label: 'Пудровый', price: 0, swatch: '#dea2a9' }, { label: 'Молочный', price: 0, swatch: '#f5e5cb' }, { label: 'Фисташковый', price: 150, swatch: '#b5c296' }, { label: 'Шоколадный', price: 150, swatch: '#9e6558' }],
  decoration: [{ label: 'Без декора', price: 0 }, { label: 'Ягоды', price: 450 }, { label: 'Кремовые розы', price: 500 }, { label: 'Шоколад', price: 380 }],
};
export type BuilderField = keyof typeof builderOptions;
export const builderFields = Object.keys(builderOptions) as BuilderField[];
export type CakeConfig = Record<BuilderField, number> & { inscription: string; date: string };
export const defaultCake: CakeConfig = { weight: 1, shape: 0, sponge: 0, filling: 0, cream: 0, color: 0, decoration: 1, inscription: '', date: '' };

export function dateFromToday(days = 0) {
  const date = new Date(Date.now() + 6 * 60 * 60 * 1000);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const shortDate = (date: string) => new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
export const validDate = (date: unknown, min: string, max = dateFromToday(60)): date is string => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < min || date > max) return false;
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
};

export function parseCake(value: unknown): CakeConfig | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const { inscription, date } = record;
  if (typeof inscription !== 'string' || inscription.length > 35 || !validDate(date, '2000-01-01')) return null;
  const cake = { ...defaultCake, inscription: inscription.trim(), date };
  for (const field of builderFields) {
    const option = record[field];
    if (typeof option !== 'number' || !Number.isInteger(option) || !builderOptions[field][option]) return null;
    cake[field] = option;
  }
  return cake;
}

export const cakePrice = (cake: CakeConfig) => builderFields.reduce((total, field) => total + builderOptions[field][cake[field]].price, cake.inscription.trim() ? 200 : 0);
export const cakeLabel = (cake: CakeConfig) => [builderOptions.weight[cake.weight].label, builderOptions.shape[cake.shape].label, builderOptions.filling[cake.filling].label].join(' · ');
export type CartItem = { key: string; id: string; variant: string; count: number; cake?: CakeConfig };
export const newItem = (id: string, count = 1, variant = 'standard'): CartItem => ({ key: `${id}:${variant}`, id, variant, count });
export const customItem = (cake: CakeConfig): CartItem => ({ ...newItem('custom'), key: `custom:${JSON.stringify(cake)}`, cake });

export function resolveItem(item: CartItem) {
  if (item.id === 'custom' && item.cake) return { name: 'Индивидуальный торт', details: cakeLabel(item.cake), price: cakePrice(item.cake), image: imagePath('p05.jpg') };
  const product = productById.get(item.id);
  const variant = product && optionsFor(product).find(value => value.id === item.variant);
  if (!product || !variant) return undefined;
  return { name: product.name, details: variant.label, price: variant.price, image: product.image };
}

export function parseCart(data: unknown): CartItem[] | null {
  if (!Array.isArray(data) || data.length > 100) return null;
  const items = new Map<string, CartItem>();
  for (const value of data) {
    if (!value || typeof value !== 'object') return null;
    const { id, variant, count } = value;
    if (typeof id !== 'string' || typeof variant !== 'string' || !Number.isInteger(count) || count < 1 || count > 20) return null;
    const cake = id === 'custom' ? parseCake(value.cake) : null;
    if (id === 'custom' && !cake) return null;
    const item = cake ? { ...customItem(cake), count } : newItem(id, count, variant);
    const existing = items.get(item.key);
    if (!resolveItem(item) || existing) return null;
    items.set(item.key, item);
  }
  return [...items.values()];
}

export const orderHours = { open: '10:00', close: '20:00' } as const;
export type Delivery = 'pickup' | 'delivery';
export const promoRate = (code: string) => code.trim().toUpperCase() === 'ROSE10' ? 0.1 : 0;
export function totals(items: CartItem[], code: string, method: Delivery) {
  const subtotal = items.reduce((sum, item) => sum + (resolveItem(item)?.price ?? 0) * item.count, 0);
  const discount = Math.round(subtotal * promoRate(code));
  const delivery = subtotal > 0 && method === 'delivery' && subtotal - discount < 5500 ? 490 : 0;
  return { subtotal, discount, delivery, total: subtotal - discount + delivery };
}

export type ContactMethod = 'phone' | 'telegram';
export type Customer = {
  name: string; contactMethod: ContactMethod; phone: string; telegram: string; email: string;
  address: string; date: string; time: string; comment: string;
};
export const blankCustomer: Customer = { name: '', contactMethod: 'phone', phone: '', telegram: '', email: '', address: '', date: '', time: '', comment: '' };
export const phoneExample = '+7 900 000 00 00';

export function normalizeTelegram(value: string) {
  const username = value.trim().replace(/^@/, '');
  return /^[a-zA-Z0-9_]{5,32}$/.test(username) ? `@${username}` : '';
}

export function formatPhone(value: string) {
  const input = value.trim();
  if (!input || input === '+') return input;
  if (!/^\+?[\d\s()-]+$/.test(input)) return value;

  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  const international = input.startsWith('+');
  if (international && !digits.startsWith('7')) return value;

  // A full ten-digit number can be pasted without a country or trunk prefix.
  const hasPrefix = international || (digits.length !== 10 && /^[78]/.test(digits));
  const local = hasPrefix ? digits.slice(1) : digits;
  if (local.length > 10) return value;
  return ['+7', local.slice(0, 3), local.slice(3, 6), local.slice(6, 8), local.slice(8)].filter(Boolean).join(' ');
}

export const minimumDate = (cart: CartItem[]) => cart.some(item => item.cake) ? dateFromToday(3) : dateFromToday(1);
export function customerErrors(customer: Customer, method: Delivery, cart: CartItem[]) {
  const errors: Partial<Record<keyof Customer, string>> = {};
  if (customer.name.trim().length < 2 || customer.name.length > 70) errors.name = 'Укажите имя от 2 до 70 символов.';
  if (customer.contactMethod === 'telegram') {
    if (!normalizeTelegram(customer.telegram)) errors.telegram = 'Введите имя пользователя Telegram, например @username. Подходят 5–32 латинские буквы, цифры или подчёркивания.';
  } else if (!/^\+7 \d{3} \d{3} \d{2} \d{2}$/.test(formatPhone(customer.phone))) errors.phone = `Введите номер в формате ${phoneExample}.`;
  if ((cart.some(item => item.id === certificateId) || customer.email) && (customer.email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email))) errors.email = 'Введите адрес электронной почты.';
  if (method === 'delivery' && (customer.address.trim().length < 8 || customer.address.length > 200)) errors.address = 'Укажите улицу, дом и квартиру или офис.';
  if (!validDate(customer.date, minimumDate(cart))) errors.date = 'Выберите доступную дату получения.';
  const dates = new Set(cart.flatMap(item => item.cake ? [item.cake.date] : []));
  if (dates.size && (dates.size > 1 || !dates.has(customer.date))) errors.date = 'Дата получения должна совпадать с датой каждого индивидуального торта.';
  if (!/^\d{2}:[0-5]\d$/.test(customer.time) || customer.time < orderHours.open || customer.time > orderHours.close) {
    errors.time = `Выберите время с ${orderHours.open} до ${orderHours.close}.`;
  }
  if (customer.comment.length > 500) errors.comment = 'Сократите комментарий до 500 символов.';
  return errors;
}
