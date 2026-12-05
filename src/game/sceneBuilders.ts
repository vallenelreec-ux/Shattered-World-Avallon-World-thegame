import * as THREE from 'three';

export type MergePart = [
  THREE.BufferGeometry,
  number,
  number?,
  number?,
  number?,
  number?,
  number?,
];

export function makeBlob(r: number, bump = 0.22): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + Math.sin(x * 7.1 + y * 13.3 + z * 5.7) * bump;
    p.setXYZ(i, x * k, y * k * 0.88, z * k);
  }
  return g;
}

export function makeBlade(
  len: number,
  wide: number,
  rise: number,
  droop: number,
  yaw: number,
  n = 4,
  both = true
): THREE.BufferGeometry {
  const pt = (u: number, s: number): [number, number, number] => [
    len * u,
    rise * Math.sin(u * Math.PI * 0.75) - droop * u * u,
    s * wide * Math.sin(Math.PI * Math.min(0.92, u * 0.8 + 0.12)),
  ];
  const pos: number[] = [];
  const tri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => {
    pos.push(...a, ...b, ...c);
    if (both) pos.push(...a, ...c, ...b);
  };
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    tri(pt(a, -1), pt(b, -1), pt(b, 1));
    tri(pt(a, -1), pt(b, 1), pt(a, 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.rotateY(yaw);
  return g;
}

export function mergeParts(rand: () => number, parts: MergePart[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, rz = 0] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    g.applyMatrix4(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(rx, 0, rz))
        .setPosition(x, y, z)
    );
    const p = g.attributes.position;
    const c = new THREE.Color(color);
    for (let i = 0; i < p.count; i += 3) {
      const k = 0.9 + rand() * 0.2;
      for (let j = i; j < i + 3; j++) {
        pos.push(p.getX(j), p.getY(j), p.getZ(j));
        col.push(c.r * k, c.g * k, c.b * k);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

export function makeLowMat(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.95,
  });
}

export const makeCyl = (a: number, b: number, h: number, n = 6) =>
  new THREE.CylinderGeometry(a, b, h, n);
export const makeCone = (r: number, h: number, n = 7) => new THREE.ConeGeometry(r, h, n);
export const makeIco = (r: number) => new THREE.IcosahedronGeometry(r, 0);
export const makeBox = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
