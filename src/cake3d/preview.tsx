import { createRoot } from 'react-dom/client';
import { Flower2 } from 'lucide-react';
import '@fontsource-variable/manrope';
import '@fontsource-variable/cormorant-garamond';
import '@fontsource-variable/cormorant-garamond/wght-italic.css';
import { Cake3D } from './Cake3D';
import './preview.css';

function Preview() {
  return <div className="cake-preview">
    <header className="cake-preview-header"><span><Flower2 size={26} strokeWidth={1.4} /> Сахар и Роза</span><p>Предпросмотр 3D-модели</p></header>
    <main className="cake-preview-layout">
      <div className="cake-preview-copy">
        <h1>Ваниль<br /><em>и ягоды</em></h1>
        <p>Откройте торт по слоям и рассмотрите ванильный бисквит, ягодное конфи, крем и шоколадный декор.</p>
        <ul className="cake-preview-ingredients" aria-label="Слои торта"><li>Ванильный бисквит</li><li>Сливочный крем</li><li>Ягодное конфи</li><li>Ягоды и шоколад</li></ul>
      </div>
      <div className="cake-preview-art"><Cake3D /></div>
    </main>
  </div>;
}

createRoot(document.getElementById('cake-preview-root')!).render(<Preview />);
