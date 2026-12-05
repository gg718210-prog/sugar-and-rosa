import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomFrom, type CakeMaterials } from './materials';
import { cakeFootprint, shapeGeometry, type Footprint } from './footprint';

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
type Layer = { group: THREE.Group; y: number; spread: number; slide: number };

export function disposeCakeGeometry(root: THREE.Object3D) {
  root.traverse(object => {
    if (object instanceof THREE.Mesh) object.geometry.dispose();
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
}

function solid(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function merge(parts: THREE.BufferGeometry[]) {
  const combined = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!combined) throw new Error('Unable to combine cake geometry');
  return combined;
}

function batchLayer(source: THREE.Group) {
  source.updateMatrixWorld(true);
  const result = new THREE.Group();
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  const instances: THREE.InstancedMesh[] = [];
  source.traverse(object => {
    if (object instanceof THREE.InstancedMesh) { instances.push(object); return; }
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
    const list = batches.get(object.material) ?? [];
    list.push(object);
    batches.set(object.material, list);
  });
  for (const [material, meshes] of batches) {
    const nonIndexed = meshes.some(mesh => !mesh.geometry.index);
    const geometry = meshes.map(mesh => {
      const piece = nonIndexed && mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      piece.applyMatrix4(mesh.matrixWorld);
      mesh.geometry.dispose();
      return piece;
    });
    result.add(solid(merge(geometry), material));
  }
  for (const mesh of instances) {
    mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    result.add(mesh);
  }
  return result;
}

function radial(points: [number, number][], steps: number, uneven = 0, offset = 0) {
  const mesh = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), steps);
  if (!uneven) return mesh;
  const position = mesh.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const angle = Math.atan2(x, z);
    const jitter = Math.sin(angle * 7 + y * 16 + offset) * .46 + Math.cos(angle * 13 + y * 27) * .31 + Math.sin(angle * 30 + y * 41) * .23;
    position.setXYZ(i, x * (1 + uneven * jitter), y + uneven * Math.sin(angle * 8 + offset) * Math.min(.38, Math.hypot(x, z) / 3), z * (1 + uneven * jitter));
  }
  mesh.computeVertexNormals();
  return mesh;
}

function pigment(geometry: THREE.BufferGeometry, sample: (x: number, y: number, z: number) => THREE.Color) {
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const color = sample(positions.getX(i), positions.getY(i), positions.getZ(i));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function sponge(materials: CakeMaterials, radius: number, height: number, seed: number, footprint: Footprint) {
  const group = new THREE.Group();
  const h = height / 2;
  const profile: [number, number][] = [
    [0, -h + .014], [radius * .94, -h], [radius * .982, -h + .016], [radius * .998, -h + .044],
    [radius, -h * .48], [radius * .998, 0], [radius * 1.002, h * .52], [radius * .995, h - .044], [radius * .98, h - .014], [radius * .945, h],
  ];
  group.add(solid(shapeGeometry(radial(profile, 144, .011, seed), footprint), materials.crust));
  const cap = new THREE.CircleGeometry(radius * .957, 144);
  cap.rotateX(-HALF_PI);
  cap.translate(0, h + .001, 0);
  group.add(solid(shapeGeometry(cap, footprint), materials.crumb));
  return group;
}

function whipped(radius: number, height: number, phase = 0) {
  const rings = 15;
  const steps = 32;
  const vertices: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const shape = Math.max(.013, (Math.sin(t * Math.PI) ** .68 * 1.06 + .05) * (1 - .5 * t));
    const twist = t * 1.85 + phase;
    for (let column = 0; column <= steps; column++) {
      const u = column / steps;
      const angle = u * TAU;
      const ribs = 1 + .135 * Math.cos(angle * 8 + twist * 3.9) + .032 * Math.cos(angle * 16 + twist * 7.8);
      const r = radius * shape * ribs;
      vertices.push(Math.sin(angle) * r + .09 * radius * t * t, t * height, Math.cos(angle) * r - .2 * radius * t ** 3);
      uv.push(u, t);
      if (row === rings || column === steps) continue;
      const base = row * (steps + 1) + column;
      const up = base + steps + 1;
      indices.push(base, base + 1, up, base + 1, up + 1, up);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function frosting(materials: CakeMaterials, radius: number, seed: number, footprint: Footprint) {
  const group = new THREE.Group();
  const rand = randomFrom(seed);
  group.add(solid(shapeGeometry(radial([[0, -.151], [radius * .89, -.147], [radius * .925, -.119], [radius * .93, .12], [radius * .89, .147], [0, .151]], 112, .018, seed), footprint), materials.cream));
  const nozzles: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 38; i++) {
    const angle = i / 38 * TAU + rand() * .025;
    const center = radius * (.914 + rand() * .015) * footprint(angle);
    const swirl = whipped(.15 + rand() * .021, .278 + rand() * .045, rand() * 2);
    swirl.rotateZ(-.22 + rand() * .23).rotateY(-angle + 1.0);
    swirl.translate(Math.cos(angle) * center, -.143, Math.sin(angle) * center);
    nozzles.push(swirl);
  }
  group.add(solid(merge(nozzles), materials.cream));
  return group;
}

function compote(materials: CakeMaterials, radius: number, seed: number, footprint: Footprint) {
  const group = new THREE.Group();
  group.add(solid(shapeGeometry(radial([[0, -.04], [radius * .87, -.043], [radius * .923, -.04], [radius * .97, -.025], [radius * .98, .011], [radius * .964, .035], [radius * .917, .045], [0, .043]], 144, .035, seed), footprint), materials.jam));
  const rand = randomFrom(seed);
  const spots: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 33; i++) {
    const angle = i / 33 * TAU + rand() * .075;
    const portion = radius * (.927 + rand() * .061) * footprint(angle);
    const blob = new THREE.SphereGeometry(1, 12, 8);
    blob.scale(.052 + rand() * .065, .027 + rand() * .056, .039 + rand() * .068);
    blob.rotateY(-angle);
    blob.translate(Math.cos(angle) * portion, -.008 + rand() * .049, Math.sin(angle) * portion);
    spots.push(blob);
  }
  group.add(solid(merge(spots), materials.jam));
  return group;
}

function strawberryWidth(y: number) {
  return (.66 + .3 * (y + 1) / 2) * (1 + .12 * Math.exp(-((y - .38) ** 2) * 7));
}

function seedIndent(angle: number, y: number) {
  const row = (y + .92) / .163;
  const nearRow = Math.round(row);
  const u = angle / TAU * 13 - (nearRow % 2) * .5;
  return Math.exp(-((u - Math.round(u)) ** 2) * 20 - ((row - nearRow) ** 2) * 16) * .022;
}

function leafBlade(length: number, width: number, phase: number) {
  const vertices: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    for (let j = 0; j <= 4; j++) {
      const across = j / 2 - 1;
      const teeth = 1 + Math.cos(i * 2.67 + phase) * .12 * Math.abs(across);
      vertices.push(across * width * Math.sin(t * Math.PI) ** .72 * teeth, Math.sin(t * 3.1) * length * .24 + (1 - Math.abs(across)) * .032 * Math.sin(t * Math.PI) - t * length * .16, t * length);
      uv.push(j * .25, t);
      if (i === 12 || j === 4) continue;
      const a = i * 5 + j;
      indices.push(a, a + 1, a + 5, a + 1, a + 6, a + 5);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const dark = new THREE.Color('#49612b');
  const green = new THREE.Color('#78933c');
  return pigment(geom, (x, y, z) => dark.clone().lerp(green, .18 + .44 * Math.exp(-Math.abs(x) * 66) + .24 * Math.sin(z * 73 + y * 71) ** 2));
}

function strawberry(materials: CakeMaterials, seed: number) {
  const group = new THREE.Group();
  const mesh = new THREE.SphereGeometry(1, 55, 37);
  const positions = mesh.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const angle = Math.atan2(x, z);
    const puff = strawberryWidth(y) * (1 + .043 * Math.sin(angle * 3 + y) - seedIndent(angle, y));
    positions.setXYZ(i, x * puff, y * 1.115, z * puff);
  }
  mesh.computeVertexNormals();
  const scarlet = new THREE.Color('#bc1027');
  const deep = new THREE.Color('#690c21');
  const top = new THREE.Color('#f35a32');
  pigment(mesh, (x, y, z) => deep.clone().lerp(scarlet, .3 + (y + 1.12) * .22 + Math.sin(x * 13 + z * 12) * .1).lerp(top, Math.max(0, y - .67) * .69));
  group.add(solid(mesh, materials.strawberry));

  const rand = randomFrom(seed);
  const hints = new THREE.Object3D();
  const seeds = new THREE.SphereGeometry(1, 6, 4);
  const groupSeeds = new THREE.InstancedMesh(seeds, materials.seed, 13 * 12);
  let index = 0;
  const almond = new THREE.Color('#fff1aa');
  const toasted = new THREE.Color('#9c6834');
  for (let row = 0; row < 12; row++) {
    const y = -.92 + row * .163;
    const r = Math.sqrt(1 - y * y) * strawberryWidth(y);
    for (let col = 0; col < 13; col++) {
      const angle = ((col + (row % 2) * .5) / 13) * TAU;
      const turn = r * (1 + .043 * Math.sin(angle * 3 + y) - .015);
      hints.position.set(Math.sin(angle) * turn, y * 1.115, Math.cos(angle) * turn);
      hints.rotation.set(0, angle, .24 - rand() * .48);
      const size = .64 + rand() * .48;
      hints.scale.set(.026 * size, .054 * size, .018 * size);
      hints.updateMatrix();
      groupSeeds.setMatrixAt(index, hints.matrix);
      groupSeeds.setColorAt(index++, almond.clone().lerp(toasted, rand() * .75));
    }
  }
  group.add(groupSeeds);
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const leaf = leafBlade(.67 + rand() * .36, .12 + rand() * .045, i);
    leaf.rotateY(i / 6 * TAU + rand() * .23).translate(0, .98, 0);
    leaves.push(leaf);
  }
  const stalk = new THREE.CylinderGeometry(.035, .066, .25, 9);
  stalk.rotateZ(.27).translate(-.025, 1.08, .03);
  leaves.push(pigment(stalk, () => new THREE.Color('#697c2b')));
  group.add(solid(merge(leaves), materials.leaf));
  return group;
}

function strawberrySlice(materials: CakeMaterials) {
  const shape = new THREE.Shape();
  shape.moveTo(0, .9);
  shape.bezierCurveTo(-.4, 1.1, -.87, .8, -.73, .22);
  shape.bezierCurveTo(-.65, -.23, -.28, -.9, 0, -.94);
  shape.bezierCurveTo(.26, -.94, .64, -.21, .73, .22);
  shape.bezierCurveTo(.87, .79, .41, 1.08, 0, .9);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: .18, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 2, curveSegments: 14 });
  const rind = new THREE.Color('#aa1231');
  const wet = new THREE.Color('#ee5260');
  const flesh = new THREE.Color('#ffe2c3');
  pigment(geometry, (x, y, z) => {
    if (z < .17) return rind;
    const vein = .08 * Math.cos(y * 34 + x * 17) + .1 * Math.sin(x * 25 + y * 11);
    const center = Math.max(0, 1 - Math.abs(x) * 2.7 - Math.abs((y - .04) * .45) + vein);
    return wet.clone().lerp(flesh, center ** 1.45 * .83);
  });
  return solid(geometry, materials.slice);
}

function raspberry(materials: CakeMaterials, seed: number) {
  const rand = randomFrom(seed);
  const berries: THREE.BufferGeometry[] = [];
  const a = new THREE.Color('#860d2b');
  const b = new THREE.Color('#d72145');
  const rings = [[-.69, .27, 4], [-.46, .52, 7], [-.16, .69, 9], [.17, .72, 10], [.45, .64, 9], [.69, .47, 7]];
  for (const [y, radius, count] of rings) {
    const shift = rand() * TAU;
    for (let i = 0; i < count; i++) {
      const angle = shift + i / count * TAU;
      const s = .17 + rand() * .056;
      const offset = radius + (rand() - .5) * .07;
      const berry = new THREE.SphereGeometry(1, 9, 6);
      berry.scale(s * 1.05, s, s * .96).translate(Math.cos(angle) * offset, y + rand() * .09, Math.sin(angle) * offset);
      const variation = rand() * .68;
      pigment(berry, (x, y, z) => a.clone().lerp(b, variation + Math.sin(x * 7 + z * 9 - y * 4) * .12));
      berries.push(berry);
    }
  }
  return solid(merge(berries), materials.raspberry);
}

function blueberry(materials: CakeMaterials, seed: number) {
  const group = new THREE.Group();
  const geom = new THREE.SphereGeometry(1, 24, 16);
  const pos = geom.attributes.position;
  const dark = new THREE.Color('#25233e');
  const bloom = new THREE.Color('#626f9a');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x * (1 + .026 * Math.sin(y * 19)), y * .81 - Math.max(0, y - .89) * 1.6, z);
  }
  geom.computeVertexNormals();
  group.add(solid(pigment(geom, (x, y, z) => dark.clone().lerp(bloom, .37 + .15 * Math.sin(x * 14 + y * 7 + z * 12 + seed) + .25 * Math.cos(z * 8 - y * 10) ** 2)), materials.blueberry));
  const star = new THREE.Shape();
  for (let i = 0; i < 14; i++) {
    const angle = i / 14 * TAU;
    const r = i % 2 ? .18 : .35;
    if (i === 0) star.moveTo(r, 0);
    else star.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  star.closePath();
  const crown = new THREE.ShapeGeometry(star);
  crown.rotateX(-HALF_PI).translate(0, .701, 0);
  group.add(solid(crown, materials.calyx));
  return group;
}

function chocolateCurl(materials: CakeMaterials, phase: number) {
  const vertices: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= 52; i++) {
    const t = i / 52;
    const angle = t * TAU * .81 - .98;
    const r = .11 + t * .205;
    for (let j = 0; j <= 8; j++) {
      const v = j / 4 - 1;
      const width = (.06 + Math.sin(t * Math.PI) * .13) * v;
      vertices.push(Math.cos(angle) * (r + width * .38) + t * .17, Math.sin(angle) * r + .26 + width * .25, width + .082 * Math.sin(angle * .83 + phase));
      uv.push(t, j / 8);
      if (i === 52 || j === 8) continue;
      const a = i * 9 + j;
      indices.push(a, a + 1, a + 9, a + 1, a + 10, a + 9);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return solid(geom, materials.chocolate);
}

function chocolateShard(materials: CakeMaterials) {
  const outline = new THREE.Shape();
  outline.moveTo(-.12, 0);
  outline.quadraticCurveTo(-.24, .24, -.1, .52);
  outline.lineTo(.11, .38);
  outline.quadraticCurveTo(.28, .18, .16, .015);
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: .015, bevelSize: .008, bevelThickness: .007, bevelSegments: 2, curveSegments: 16 });
  return solid(geometry, materials.chocolate);
}

function stand(materials: CakeMaterials) {
  const group = new THREE.Group();
  const points: [number, number][] = [
    [0, -.56], [.66, -.56], [.69, -.549], [.693, -.52], [.66, -.505], [.59, -.487], [.51, -.45], [.44, -.41], [.34, -.36], [.29, -.308], [.29, -.254],
    [.31, -.208], [.39, -.167], [.54, -.135], [.73, -.107], [1.32, -.105], [1.45, -.092], [1.54, -.065], [1.60, -.031], [1.609, .01], [1.589, .032], [1.546, .04], [1.48, .028], [1.42, .003], [0, .003],
  ];
  group.add(solid(radial(points, 112), materials.porcelain));
  const detail = solid(new THREE.TorusGeometry(1.574, .009, 10, 116), materials.brass);
  detail.rotation.x = -HALF_PI;
  detail.position.y = .030;
  group.add(detail);
  return group;
}

function topDecor(materials: CakeMaterials) {
  const group = new THREE.Group();
  const rand = randomFrom(701);
  const dollops: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = i / 12 * TAU;
    const cream = whipped(.224 + rand() * .065, .23 + rand() * .06, rand() * TAU);
    cream.rotateZ(-.15 + rand() * .3).rotateY(-angle).translate(Math.cos(angle) * .82, -.015, Math.sin(angle) * .82);
    dollops.push(cream);
  }
  group.add(solid(merge(dollops), materials.cream));

  const fruit: [number, number, number, number, number][] = [[.57, .185, .36, .225, -.8], [-.59, .226, .22, .232, .8], [.08, .255, -.49, .24, -.48], [.55, .221, -.29, .21, -.68], [-.25, .237, .65, .19, .9]];
  for (let i = 0; i < fruit.length; i++) {
    const [x, y, z, scale, tilt] = fruit[i];
    const item = strawberry(materials, 689 + i * 52);
    item.position.set(x, y, z);
    item.scale.setScalar(scale);
    item.rotation.set(.21 + z * .86, i * .72, tilt);
    group.add(item);
  }
  for (const [i, angle] of [.29, 1.34, 2.62, 3.67, 4.81, 5.61].entries()) {
    const berry = raspberry(materials, 760 + i * 12);
    berry.scale.setScalar(.132 + rand() * .045);
    berry.position.set(Math.cos(angle) * .71, .234 + rand() * .07, Math.sin(angle) * .71);
    berry.rotation.set(.3 + rand() * .5, angle, -.25 + rand() * .53);
    group.add(berry);
  }
  for (let i = 0; i < 11; i++) {
    const angle = i / 11 * TAU + .12;
    const radius = .6 + rand() * .45;
    const berry = blueberry(materials, i);
    berry.position.set(Math.cos(angle) * radius, .17 + rand() * .105, Math.sin(angle) * radius);
    berry.scale.setScalar(.072 + rand() * .025);
    berry.rotation.set(rand() * .85, angle, rand() * .64);
    group.add(berry);
  }

  const curl = chocolateCurl(materials, 2);
  curl.position.set(.13, .18, -.12); curl.rotation.set(-.34, -.54, -.46); curl.scale.setScalar(1.08);
  const second = chocolateCurl(materials, .4);
  second.position.set(-.30, .11, -.23); second.rotation.set(.1, -.18, .37); second.scale.setScalar(.92);
  const shard = chocolateShard(materials);
  shard.position.set(.14, .16, .08); shard.rotation.set(.39, .3, -.55); shard.scale.setScalar(.81);
  group.add(curl, second, shard);

  const ganache: THREE.BufferGeometry[] = [];
  const sugar = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), materials.sugar, 680);
  const sugarPoint = new THREE.Object3D();
  for (let i = 0; i < sugar.count; i++) {
    const angle = rand() * TAU;
    const radius = Math.sqrt(rand()) * 1.19;
    const s = .005 + Math.pow(rand(), 3) * .014;
    sugarPoint.position.set(Math.cos(angle) * radius, -.011 + rand() * .008, Math.sin(angle) * radius);
    sugarPoint.scale.set(s, s * .37, s * .84);
    sugarPoint.rotation.y = rand() * TAU;
    sugarPoint.updateMatrix();
    sugar.setMatrixAt(i, sugarPoint.matrix);
  }
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.28;
    const r = .35 + rand() * .72;
    const w = .014 + rand() * .042;
    const drop = new THREE.SphereGeometry(1, 12, 9);
    drop.scale(w, w * .72, w * .85).translate(Math.cos(angle) * r, w * .33, Math.sin(angle) * r);
    ganache.push(drop);
  }
  group.add(sugar, solid(merge(ganache), materials.glaze));
  return group;
}

function addSlicedFruit(layer: THREE.Group, materials: CakeMaterials, seed: number, footprint: Footprint) {
  const rand = randomFrom(seed);
  for (let i = 0; i < 13; i++) {
    const angle = i / 13 * TAU + rand() * .17;
    const radius = (1.10 + rand() * .075) * footprint(Math.PI / 2 - angle);
    const slice = strawberrySlice(materials);
    slice.position.set(Math.sin(angle) * radius, .044 + rand() * .02, Math.cos(angle) * radius);
    slice.rotation.set(-.52 + rand() * .34, angle, -.36 + rand() * .78, 'YXZ');
    slice.scale.setScalar(.081 + rand() * .064);
    layer.add(slice);
  }
}

function replacement(group: THREE.Group, next: THREE.Group | null) {
  disposeCakeGeometry(group);
  group.clear();
  if (next) group.add(batchLayer(next));
}

function rosePetal(width: number, height: number, flare: number) {
  const points: number[] = [];
  const uv: number[] = [];
  const faces: number[] = [];
  for (let row = 0; row <= 8; row++) {
    const t = row / 8;
    for (let column = 0; column <= 8; column++) {
      const u = column / 4 - 1;
      const arc = Math.max(.02, Math.sin(Math.PI * t * .84));
      points.push(u * width * arc, height * t * (1 - .25 * u * u), t * flare - u * u * width * .49 + Math.sin(t * Math.PI) * .022);
      uv.push(column / 8, t);
      if (row === 8 || column === 8) continue;
      const index = row * 9 + column;
      faces.push(index, index + 1, index + 9, index + 1, index + 10, index + 9);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function decorativeRose(materials: CakeMaterials) {
  const petals: THREE.BufferGeometry[] = [];
  for (const [ring, count] of [5, 6, 8].entries()) {
    for (let i = 0; i < count; i++) {
      const angle = i / count * TAU + ring * .44;
      const petal = rosePetal(.077 + ring * .039, .218 - ring * .037, .033 + ring * .043);
      petal.translate(0, .018 * (2 - ring), .035 + ring * .028).rotateY(angle);
      petals.push(petal);
    }
  }
  return solid(merge(petals), materials.icing);
}

function customDecoration(materials: CakeMaterials, footprint: Footprint, style: number) {
  if (style === 0) return null;
  const group = new THREE.Group();
  const angleOf = (index: number) => -.20 - index * Math.PI / 8;

  function place(object: THREE.Object3D, angle: number, distance: number, height: number) {
    const radius = radiusFor(angle, distance);
    object.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    group.add(object);
  }

  function radiusFor(angle: number, distance: number) { return distance * footprint(angle); }

  if (style === 1) {
    for (let i = 0; i < 4; i++) {
      const berry = strawberry(materials, 680 + i * 57);
      berry.scale.setScalar(i % 2 ? .18 : .22);
      berry.rotation.set(.37 + i * .12, i * .71, i % 2 ? .66 : -.65);
      place(berry, angleOf(i * 2), .91, .195);
    }
    for (let i = 0; i < 11; i++) {
      const berry = i % 2 ? raspberry(materials, 735 + i) : blueberry(materials, 96 + i);
      berry.scale.setScalar(i % 2 ? .104 : .080);
      berry.rotation.set(.22 + i * .09, i * .58, .24);
      place(berry, angleOf(i * .71 + .4), i % 2 ? .97 : 1.07, .126 + (i % 3) * .023);
    }
  } else if (style === 2) {
    for (let i = 0; i < 6; i++) {
      const rose = decorativeRose(materials);
      rose.scale.setScalar(.81 + (i % 3) * .11);
      rose.rotation.y = i * .67;
      place(rose, angleOf(i * 1.26), .89, .054);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const chocolate = i % 2 ? chocolateShard(materials) : chocolateCurl(materials, i);
      chocolate.rotation.set(.27, -.59 + i * .45, -.41 + i * .24);
      chocolate.scale.setScalar(.80 + (i % 3) * .093);
      place(chocolate, angleOf(i * 1.95 + .1), .89, .076);
    }
    const drops: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const angle = i * .47;
      const radius = radiusFor(angle, .94 + .12 * Math.sin(i * 4));
      const drop = new THREE.SphereGeometry(1, 12, 8);
      const width = .029 + (i % 4) * .011;
      drop.scale(width, width * .53, width * .88);
      drop.translate(Math.cos(angle) * radius, .033, Math.sin(angle) * radius);
      drops.push(drop);
    }
    group.add(solid(merge(drops), materials.glaze));
  }
  return group;
}

function toppingGlaze(materials: CakeMaterials, footprint: Footprint) {
  const group = new THREE.Group();
  const edge = shapeGeometry(radial([[0, -.021], [1.223, -.021], [1.245, -.009], [1.235, .011], [1.197, .029], [0, .031]], 144, .012), footprint);
  group.add(solid(edge, materials.icing));
  const piping: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 30; i++) {
    const angle = i / 30 * TAU;
    const r = 1.10 * footprint(angle);
    const swirl = whipped(.128 + (i % 3) * .007, .111 + (i % 4) * .013, i * .31);
    swirl.rotateY(angle).translate(Math.cos(angle) * r, .014, Math.sin(angle) * r);
    piping.push(swirl);
  }
  group.add(solid(merge(piping), materials.icing));
  return group;
}

function fillingPieces(materials: CakeMaterials, footprint: Footprint, filling: number, seed: number) {
  const group = new THREE.Group();
  if (filling === 3) {
    addSlicedFruit(group, materials, seed, footprint);
    return group;
  }

  const random = randomFrom(seed);
  const pieces: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) {
    const angle = i / 15 * TAU + random() * .15;
    const radius = (1.01 + random() * .15) * footprint(angle);
    const ball = new THREE.SphereGeometry(1, 10, 7);
    const scale = .035 + random() * .035;
    ball.scale(scale * (filling === 2 ? 1.5 : 1), scale * (filling === 2 ? .46 : .84), scale * .86);
    ball.translate(Math.cos(angle) * radius, .044 + random() * .016, Math.sin(angle) * radius);
    pieces.push(ball);
  }
  group.add(solid(merge(pieces), materials.accent));
  return group;
}

function icingInscription() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 416;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .69), material);
  mesh.rotation.x = -HALF_PI;
  mesh.position.set(0, .039, .13);
  mesh.renderOrder = 2;
  mesh.visible = false;
  let painted = '';

  return {
    mesh,
    update(text: string, light: boolean) {
      const words = text.trim().split(/\s+/).filter(Boolean);
      const signature = `${light}:${words.join(' ')}`;
      if (signature === painted) return;
      painted = signature;
      mesh.visible = words.length > 0;
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!words.length) { texture.needsUpdate = true; return; }
      const phrase = words.join(' ');
      let lines = [phrase];
      if (phrase.length > 20 && words.length > 1) {
        const middle = words.findIndex((_, i) => words.slice(0, i + 1).join(' ').length >= phrase.length / 2);
        const breakAt = Math.max(1, Math.min(words.length - 1, middle + 1));
        lines = [words.slice(0, breakAt).join(' '), words.slice(breakAt).join(' ')];
      }
      let fontSize = lines.length === 2 ? 142 : 188;
      context.font = `italic bold ${fontSize}px Georgia, serif`;
      const widest = Math.max(...lines.map(line => context.measureText(line).width));
      if (widest > 922) fontSize *= 922 / widest;
      context.font = `italic bold ${Math.floor(fontSize)}px Georgia, serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = light ? '#fff1d9' : '#58232c';
      context.shadowColor = light ? '#381b25a0' : '#6a283d56';
      context.shadowOffsetY = 3;
      context.shadowBlur = 4;
      lines.forEach((line, i) => context.fillText(line, 512, 217 + (i - (lines.length - 1) / 2) * fontSize * 1.18));
      texture.needsUpdate = true;
    },
    dispose() { texture.dispose(); material.dispose(); },
  };
}

function separateTopping(source: THREE.Group, materials: CakeMaterials) {
  const foundation = new THREE.Group();
  const pieces: THREE.Object3D[] = [];
  for (const piece of [...source.children]) {
    if (piece instanceof THREE.Mesh && piece.material !== materials.chocolate
      && piece.material !== materials.raspberry) {
      foundation.add(piece);
    } else {
      // Keep each garnish's authored pivot so it can return to the exact original pose.
      source.remove(piece);
      pieces.push(piece);
    }
  }
  return new THREE.Group().add(batchLayer(foundation), ...pieces);
}

export function createCakeModel(materials: CakeMaterials, shape: number, personalized: boolean, movableTopping = false) {
  const model = new THREE.Group();
  const layers: Layer[] = [];
  const footprint = cakeFootprint(shape);
  const pedestal = stand(materials);
  model.add(pedestal);
  const jamA = compote(materials, 1.255, 421, footprint);
  const jamB = compote(materials, 1.247, 837, footprint);
  if (!personalized) {
    addSlicedFruit(jamA, materials, 176, footprint);
    addSlicedFruit(jamB, materials, 721, footprint);
  }

  function layer(source: THREE.Group, y: number, spread: number, slide = 0, separate = false) {
    const group = separate ? separateTopping(source, materials) : batchLayer(source);
    group.position.y = y;
    model.add(group);
    layers.push({ group, y, spread, slide });
    return group;
  }

  layer(sponge(materials, 1.26, .39, 64, footprint), .205, .085, -.05);
  const lowerFilling = layer(jamA, .422, .36, .06);
  layer(frosting(materials, 1.25, 568, footprint), .565, .62, -.08);
  layer(sponge(materials, 1.255, .36, 24, footprint), .884, .94, .13);
  const upperFilling = layer(jamB, 1.089, 1.20, -.04);
  layer(frosting(materials, 1.24, 818, footprint), 1.23, 1.49, .07);
  layer(sponge(materials, 1.267, .39, 11, footprint), 1.554, 1.89, -.09);
  const top = layer(personalized ? toppingGlaze(materials, footprint) : topDecor(materials), 1.768, 2.24, .12, movableTopping && !personalized);

  const inscription = personalized ? icingInscription() : null;
  const decorations = new THREE.Group();
  const fillings = [new THREE.Group(), new THREE.Group()];
  if (inscription) {
    top.add(inscription.mesh, decorations);
    lowerFilling.add(fillings[0]);
    upperFilling.add(fillings[1]);
  }
  let decoration = -1;
  let filling = -1;
  return {
    model, layers, pedestal, inscription,
    setDecoration(value: number) {
      if (!personalized || value === decoration) return;
      replacement(decorations, customDecoration(materials, footprint, value));
      decoration = value;
    },
    setFilling(value: number) {
      if (!personalized || value === filling) return;
      fillings.forEach((group, i) => replacement(group, fillingPieces(materials, footprint, value, 176 + i * 545)));
      filling = value;
    },
  };
}
