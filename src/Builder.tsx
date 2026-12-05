import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CakeSlice, Plus } from 'lucide-react';
import { Cake3D } from './cake3d/Cake3D';
import { creamColors, fillingColors, spongeColors, weightScales } from './cake3d/appearance';
import { money } from './catalog';
import { builderOptions, cakePrice, dateFromToday, defaultCake, validDate, type BuilderField, type CakeConfig } from './shop';

const labels: Record<BuilderField, string> = { weight: 'Вес', shape: 'Форма', sponge: 'Бисквит', filling: 'Начинка', cream: 'Крем', color: 'Цвет оформления', decoration: 'Декор' };
const selectFields = ['sponge', 'filling', 'cream', 'decoration'] as const;

function cakeTop(shape: number) {
  if (shape === 1) return new Path2D('M0 37 C-24 25 -103 3 -103 -19 C-103 -45 -40 -57 0 -29 C40 -57 103 -45 103 -19 C103 3 24 25 0 37Z');
  const top = new Path2D();
  if (shape === 2) top.roundRect(-96, -40, 192, 80, 14);
  else top.ellipse(0, 0, 100, 44, 0, 0, Math.PI * 2);
  return top;
}

function tint(color: string, delta: number) {
  const rgb = color.slice(1).match(/.{2}/g) ?? [];
  return `rgb(${rgb.map(value => Math.min(255, Math.max(0, parseInt(value, 16) + delta))).join(' ')})`;
}

function drawCake(canvas: HTMLCanvasElement, cake: CakeConfig) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const color = builderOptions.color[cake.color].swatch;
  const scale = .94 * weightScales[cake.weight];
  const top = cakeTop(cake.shape);
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.clearRect(0, 0, 460, 360);
  context.translate(230, 151);
  context.scale(scale, scale);

  context.save();
  context.shadowBlur = 28;
  context.shadowOffsetY = 16;
  context.shadowColor = '#58382b50';
  context.fillStyle = '#d7aea4';
  context.beginPath(); context.ellipse(0, 109, 124, 31, 0, 0, 2 * Math.PI); context.fill();
  context.restore();
  for (const [offset, plateColor] of [[105, '#c99589'], [101, '#e8bfb4'], [98, '#fff0e2']] as const) {
    context.fillStyle = plateColor;
    context.beginPath(); context.ellipse(0, offset, 126, 35, 0, 0, Math.PI * 2); context.fill();
  }
  const sideColors = [spongeColors[cake.sponge], creamColors[cake.cream], fillingColors[cake.filling]].map(value => {
    const side = context.createLinearGradient(-115, 0, 104, 0);
    side.addColorStop(0, tint(value, 16)); side.addColorStop(.53, value); side.addColorStop(1, tint(value, -39));
    return side;
  });
  for (let offset = 82; offset >= 1; offset--) {
    const band = offset % 33;
    context.fillStyle = sideColors[band >= 22 && band < 27 ? 2 : band >= 14 && band < 22 ? 1 : 0];
    context.save(); context.translate(0, offset); context.fill(top); context.restore();
  }
  const icing = context.createLinearGradient(-64, -35, 71, 44);
  icing.addColorStop(0, tint(color, 43)); icing.addColorStop(1, tint(color, 13));
  context.fillStyle = icing; context.fill(top);
  context.lineWidth = 1; context.strokeStyle = '#fff2eab0'; context.stroke(top);

  const positions = [[-67, -16], [-49, -30], [-25, -36], [26, -36], [49, -31], [68, -17]];
  if (cake.decoration) for (const [x, y] of positions) {
    if (cake.decoration === 3) {
      context.fillStyle = '#69342b';
      context.beginPath(); context.moveTo(x - 6, y + 5); context.lineTo(x + 2, y - 15); context.lineTo(x + 8, y + 4); context.fill();
      continue;
    }
    const fill = cake.decoration === 1 ? '#9a2347' : tint(color, -31);
    context.fillStyle = fill;
    context.beginPath(); context.ellipse(x, y, 7, 5, -.2, 0, 2 * Math.PI); context.fill();
    context.strokeStyle = cake.decoration === 1 ? '#dc748a' : tint(color, 24);
    context.beginPath(); context.ellipse(x, y - 1, 4, 3, -.3, 0, 1.7 * Math.PI); context.stroke();
  }
  if (cake.inscription.trim()) {
    context.fillStyle = cake.color === 3 ? '#fff1de' : '#6e3040';
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.font = `italic ${cake.inscription.length > 22 ? 13 : 17}px Georgia`;
    context.fillText(cake.inscription.trim(), 0, 3, 142);
  }
}

function BuilderSketch({ cake, label }: { cake: CakeConfig; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (canvas.current) drawCake(canvas.current, cake); }, [cake]);
  return <canvas className="builder-sketch" width="920" height="720" ref={canvas} role="img" aria-label={label} />;
}

export function Builder({ addCake }: { addCake: (cake: CakeConfig) => void }) {
  const [cake, setCake] = useState<CakeConfig>({ ...defaultCake, date: dateFromToday(3) });
  const [error, setError] = useState('');
  const minimum = dateFromToday(3);
  const maximum = dateFromToday(60);
  const { weight, shape, sponge, filling, cream, color, decoration, inscription } = cake;
  const appearance = useMemo(() => ({ weight, shape, sponge, filling, cream, color: builderOptions.color[color].swatch, decoration, inscription }), [weight, shape, sponge, filling, cream, color, decoration, inscription]);
  const previewLabel = `Ваш торт: ${builderOptions.shape[shape].label}, ${builderOptions.weight[weight].label}, ${builderOptions.sponge[sponge].label.toLowerCase()} бисквит, ${builderOptions.filling[filling].label.toLowerCase()}, ${builderOptions.cream[cream].label.toLowerCase()}, цвет ${builderOptions.color[color].label.toLowerCase()}, декор ${builderOptions.decoration[decoration].label.toLowerCase()}${inscription ? `, надпись «${inscription}»` : ''}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validDate(cake.date, minimum)) { setError('Выберите дату минимум за три дня до получения.'); return; }
    addCake({ ...cake, inscription: cake.inscription.trim() });
    setError('');
  }

  return <section id="atelier" className="builder-section" aria-labelledby="builder-title"><div className="page-width">
    <div className="section-heading"><div><h2 id="builder-title">Торт по <em>вашим правилам</em></h2><p>Выберите вкус и оформление. Модель и стоимость обновятся сразу.</p></div></div>
    <div className="builder-grid">
      <div className="builder-preview"><div className="preview-note"><CakeSlice size={18} /> Ваш торт</div>
        <Cake3D className="builder-cake3d" appearance={appearance} defer label={previewLabel} fallback={<BuilderSketch cake={cake} label={previewLabel} />} />
        <div className="cake-caption"><strong>{builderOptions.sponge[sponge].label} бисквит</strong><span>{builderOptions.filling[filling].label} · {builderOptions.cream[cream].label.toLowerCase()}</span></div>
      </div>
      <form className="builder-form" onSubmit={submit}>
        {(['weight', 'shape'] as const).map(field => <fieldset key={field}><legend>{labels[field]}</legend><div className="choice-row">{builderOptions[field].map((choice, index) => <label key={choice.label}><input type="radio" name={field} checked={cake[field] === index} onChange={() => setCake(previous => ({ ...previous, [field]: index }))} /><span>{choice.label}</span></label>)}</div></fieldset>)}
        <div className="builder-selects">{selectFields.map(field => <label key={field}>{labels[field]}<select value={cake[field]} onChange={event => setCake(previous => ({ ...previous, [field]: Number(event.target.value) }))}>{builderOptions[field].map((option, index) => <option value={index} key={option.label}>{option.label}</option>)}</select></label>)}</div>
        <fieldset><legend>{labels.color}</legend><div className="color-options">{builderOptions.color.map((color, index) => <label key={color.label}><input type="radio" name="cake-color" checked={cake.color === index} onChange={() => setCake(previous => ({ ...previous, color: index }))} /><span style={{ backgroundColor: color.swatch }} aria-hidden="true" /><span className="sr-only">{color.label}</span></label>)}<span className="muted">{builderOptions.color[cake.color].label}</span></div></fieldset>
        <div className="builder-selects"><label>Надпись <span className="muted">+200 ₽</span><input value={cake.inscription} maxLength={35} placeholder="Например, с любовью!" onChange={event => setCake(previous => ({ ...previous, inscription: event.target.value }))} /></label><label>Дата получения<input type="date" min={minimum} max={maximum} required value={cake.date} onChange={event => { setError(''); setCake(previous => ({ ...previous, date: event.target.value })); }} /></label></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="builder-bottom"><div><small>Стоимость торта</small><strong aria-live="polite">{money(cakePrice(cake))}</strong></div><button type="submit" className="button button-filled"><Plus size={19} /> В корзину</button></div>
      </form>
    </div>
  </div></section>;
}
