import * as THREE from 'three';

export function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function painting(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  return { canvas, ctx };
}

function texture(canvas: HTMLCanvasElement, isColor = true) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.anisotropy = 4;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

function crumbMaps(crust: boolean) {
  const width = 512;
  const height = crust ? 256 : 512;
  const color = painting(width, height);
  const relief = painting(width, height);
  const rand = randomFrom(crust ? 231 : 1221);
  const image = color.ctx.createImageData(width, height);
  const bump = relief.ctx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const edge = Math.pow(Math.abs(y / (height - 1) * 2 - 1), 4.8);
    for (let x = 0; x < width; x++) {
      const index = (x + y * width) * 4;
      const fleck = (rand() - .5) * 37 + Math.sin(x / 8 + Math.cos(y / 11)) * 4 + Math.sin(y / 4 - x / 11) * 3;
      const toast = crust ? 54 * edge + 8 * Math.sin(x * Math.PI / 64) : 0;
      image.data[index] = (crust ? 192 : 214) + fleck - toast;
      image.data[index + 1] = (crust ? 132 : 174) + fleck * .9 - toast * 1.19;
      image.data[index + 2] = (crust ? 77 : 115) + fleck * .69 - toast * .86;
      image.data[index + 3] = 255;
      bump.data[index] = bump.data[index + 1] = bump.data[index + 2] = 144 + fleck;
      bump.data[index + 3] = 255;
    }
  }
  color.ctx.putImageData(image, 0, 0);
  relief.ctx.putImageData(bump, 0, 0);
  const poreCount = crust ? 6400 : 8700;
  for (let i = 0; i < poreCount; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const radius = .28 + Math.pow(rand(), 4.2) * (crust ? 4.4 : 6.6);
    const rotation = rand() * Math.PI;
    for (const [ctx, fill, rim] of [[color.ctx, 'rgba(86,45,17,.47)', 'rgba(255,215,155,.53)'], [relief.ctx, 'rgba(7,7,7,.76)', 'rgba(230,230,230,.58)']] as const) {
      ctx.beginPath(); ctx.ellipse(x + radius * .14, y + radius * .27, radius * 1.12, radius * .66, rotation, 0, Math.PI * 2);
      ctx.fillStyle = rim; ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y, radius, radius * .54, rotation, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill();
    }
  }
  return { map: texture(color.canvas), bumpMap: texture(relief.canvas, false) };
}

function glazeGrain() {
  const { ctx, canvas } = painting(256, 256);
  const rand = randomFrom(105);
  const data = ctx.createImageData(256, 256);
  for (let i = 0; i < data.data.length; i += 4) {
    const x = i / 4 % 256;
    const y = Math.floor(i / 1024);
    const value = 137 + (rand() - .5) * 36 + Math.sin(y / 4 + Math.sin(x / 27)) * 13 + Math.cos(x / 13 - y / 16) * 6;
    data.data.set([value, value, value, 255], i);
  }
  ctx.putImageData(data, 0, 0);
  return texture(canvas, false);
}

export function shadowTexture() {
  const { ctx, canvas } = painting(128, 128);
  const velvet = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
  velvet.addColorStop(0, 'rgba(60,31,26,.36)');
  velvet.addColorStop(.42, 'rgba(77,44,31,.18)');
  velvet.addColorStop(1, 'rgba(85,55,47,0)');
  ctx.fillStyle = velvet; ctx.fillRect(0, 0, 128, 128);
  return texture(canvas);
}

export function cakeMaterials() {
  const grain = glazeGrain();
  return {
    crust: new THREE.MeshStandardMaterial({ ...crumbMaps(true), bumpScale: .048, roughness: .88, envMapIntensity: .42 }),
    crumb: new THREE.MeshStandardMaterial({ ...crumbMaps(false), bumpScale: .052, roughness: .9, envMapIntensity: .38 }),
    cream: new THREE.MeshPhysicalMaterial({ color: '#ffe9d0', roughness: .45, bumpMap: grain, bumpScale: .015, clearcoat: .13, clearcoatRoughness: .51, sheen: .13, sheenColor: '#f6d2b1', envMapIntensity: .44 }),
    icing: new THREE.MeshPhysicalMaterial({ color: '#dea2a9', roughness: .44, bumpMap: grain, bumpScale: .012, clearcoat: .17, clearcoatRoughness: .45, envMapIntensity: .48 }),
    accent: new THREE.MeshPhysicalMaterial({ color: '#a51f42', roughness: .31, clearcoat: .48, envMapIntensity: .55 }),
    jam: new THREE.MeshPhysicalMaterial({ color: '#741029', roughness: .3, bumpMap: grain, bumpScale: .024, clearcoat: .63, clearcoatRoughness: .27, envMapIntensity: .61 }),
    strawberry: new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: .36, bumpMap: grain, bumpScale: .005, clearcoat: .54, clearcoatRoughness: .31, envMapIntensity: .65 }),
    seed: new THREE.MeshStandardMaterial({ color: '#e9b569', roughness: .63, envMapIntensity: .35 }),
    slice: new THREE.MeshPhysicalMaterial({ color: '#fff0d9', vertexColors: true, roughness: .38, clearcoat: .43, clearcoatRoughness: .32, envMapIntensity: .64 }),
    raspberry: new THREE.MeshPhysicalMaterial({ color: '#fff', vertexColors: true, roughness: .46, clearcoat: .33, clearcoatRoughness: .4, bumpMap: grain, bumpScale: .009, envMapIntensity: .64 }),
    blueberry: new THREE.MeshPhysicalMaterial({ color: '#fff', vertexColors: true, roughness: .51, bumpMap: grain, bumpScale: .006, sheen: .27, sheenColor: '#b2bded', envMapIntensity: .76 }),
    calyx: new THREE.MeshStandardMaterial({ color: '#252641', roughness: .82 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: true, side: THREE.DoubleSide, roughness: .58, envMapIntensity: .45 }),
    chocolate: new THREE.MeshPhysicalMaterial({ color: '#4d2019', roughness: .32, bumpMap: grain, bumpScale: .007, clearcoat: .47, clearcoatRoughness: .31, envMapIntensity: .8, side: THREE.DoubleSide }),
    glaze: new THREE.MeshPhysicalMaterial({ color: '#542417', roughness: .18, clearcoat: .85, clearcoatRoughness: .16, envMapIntensity: .88 }),
    sugar: new THREE.MeshStandardMaterial({ color: '#fff8e9', roughness: .64, envMapIntensity: .35 }),
    porcelain: new THREE.MeshPhysicalMaterial({ color: '#f4e5d6', roughness: .23, metalness: 0, clearcoat: .72, clearcoatRoughness: .22, envMapIntensity: .56 }),
    brass: new THREE.MeshStandardMaterial({ color: '#b28047', metalness: .77, roughness: .31, envMapIntensity: .81 }),
  };
}

export type CakeMaterials = ReturnType<typeof cakeMaterials>;
