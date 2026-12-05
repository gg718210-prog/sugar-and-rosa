import * as THREE from 'three';

const fullTurn = Math.PI * 2;
export type Footprint = (angle: number) => number;
export const circle: Footprint = () => 1;

export function cakeFootprint(shape: number): Footprint {
  if (shape === 0) return circle;
  if (shape === 2) return angle => .95 / (Math.abs(Math.cos(angle)) ** 5 + Math.abs(Math.sin(angle)) ** 5) ** .2;

  const outline = new THREE.Shape();
  outline.moveTo(0, -.49);
  outline.bezierCurveTo(-.52, -1.11, -1.13, -.81, -1.03, -.19);
  outline.bezierCurveTo(-.91, .27, -.33, .77, 0, 1.04);
  outline.bezierCurveTo(.33, .77, .91, .27, 1.03, -.19);
  outline.bezierCurveTo(1.13, -.81, .52, -1.11, 0, -.49);
  const points = outline.getPoints(32);
  const resolution = 360;
  const radii = Array.from({ length: resolution }, (_, index) => {
    const angle = index * fullTurn / resolution;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    let nearest = Infinity;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const edgeX = points[i].x - a.x;
      const edgeZ = points[i].y - a.y;
      const cross = x * edgeZ - z * edgeX;
      if (Math.abs(cross) < 1e-8) continue;
      const distance = (a.x * edgeZ - a.y * edgeX) / cross;
      const segment = (a.x * z - a.y * x) / cross;
      if (distance > 0 && segment >= -1e-7 && segment <= 1 + 1e-7) nearest = Math.min(nearest, distance);
    }
    return Number.isFinite(nearest) ? nearest : 1;
  });
  return angle => {
    const sample = ((angle + fullTurn) % fullTurn) * resolution / fullTurn;
    const index = Math.floor(sample) % resolution;
    return THREE.MathUtils.lerp(radii[index], radii[(index + 1) % resolution], sample - Math.floor(sample));
  };
}

export function shapeGeometry<T extends THREE.BufferGeometry>(geometry: T, footprint: Footprint) {
  if (footprint === circle) return geometry;
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const scale = footprint(Math.atan2(z, x));
    position.setX(i, x * scale);
    position.setZ(i, z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}
