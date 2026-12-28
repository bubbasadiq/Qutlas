// 3D files other programs open, with every piece kept apart and in its own colour: 3MF for printers, GLB for the web and phones, OBJ for drawing programs.
import { strToU8, zipSync } from 'fflate';
import type { Skin } from './kernel.ts';
import { stuff } from './stuff.ts';

const n = (value: number) => String(Number(value.toFixed(4)));
const safe = (words: string) => words.replace(/[<>&"']/g, ' ').trim() || 'Piece';
// Depth comes towards you here. On a printer's plate, up is the third number.
export function to3mf(skins: Skin[], title: string): Uint8Array {
  const colours = [...new Set(skins.map((one) => one.colour))];
  const objects = skins.map(({ label, points, triangles, colour }, i) => {
    const corners: string[] = [];
    for (let k = 0; k < points.length; k += 3) corners.push(`<vertex x="${n(points[k])}" y="${n(-points[k + 2])}" z="${n(points[k + 1])}"/>`);
    const sides: string[] = [];
    for (let k = 0; k < triangles.length; k += 3) sides.push(`<triangle v1="${triangles[k]}" v2="${triangles[k + 1]}" v3="${triangles[k + 2]}"/>`);
    return `<object id="${i + 2}" name="${safe(label)}" type="model" pid="1" pindex="${colours.indexOf(colour)}"><mesh><vertices>${corners.join('')}</vertices><triangles>${sides.join('')}</triangles></mesh></object>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${safe(title)}</metadata><metadata name="Application">Qutlas</metadata><resources><basematerials id="1">${colours.map((one) => `<base name="${one.slice(1)}" displaycolor="${one.toUpperCase()}FF"/>`).join('')}</basematerials>${objects.join('')}</resources><build>${skins.map((_, i) => `<item objectid="${i + 2}"/>`).join('')}</build></model>`;
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': strToU8(model),
  });
}

export function toObj(skins: Skin[]): string {
  const out = ['# Qutlas. Millimetres.'];
  let from = 1;
  skins.forEach(({ label, points, triangles }, i) => {
    out.push(`o ${safe(label).replace(/\s+/g, '_')}_${i + 1}`);
    for (let k = 0; k < points.length; k += 3) out.push(`v ${n(points[k])} ${n(points[k + 1])} ${n(points[k + 2])}`);
    for (let k = 0; k < triangles.length; k += 3) out.push(`f ${triangles[k] + from} ${triangles[k + 1] + from} ${triangles[k + 2] + from}`);
    from += points.length / 3;
  });
  return `${out.join('\n')}\n`;
}

// One file with everything in it, in metres as that format wants.
export function toGlb(skins: Skin[]): Uint8Array {
  const light = (hex: string) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const looks = [...new Map(skins.map((one) => [`${one.material}${one.colour}`, one])).entries()];
  const views: object[] = [];
  const reads: object[] = [];
  const chunks: Uint8Array[] = [];
  let at = 0;
  const put = (bytes: Uint8Array, target: number) => { views.push({ buffer: 0, byteOffset: at, byteLength: bytes.length, target }); chunks.push(bytes); at += bytes.length; const pad = (4 - (at % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); at += pad; } return views.length - 1; };
  const meshes = skins.map((one) => {
    // Each side has corners of its own, so its edges look sharp.
    const count = one.triangles.length;
    const spots = new Float32Array(count * 3);
    const ways = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 3) {
      const p = [0, 1, 2].map((k) => [0, 1, 2].map((d) => one.points[one.triangles[i + k] * 3 + d] / 1000));
      const [u, v] = [1, 2].map((k) => p[k].map((c, d) => c - p[0][d]));
      const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const long = Math.hypot(...w) || 1;
      for (let k = 0; k < 3; k += 1) for (let d = 0; d < 3; d += 1) { spots[(i + k) * 3 + d] = p[k][d]; ways[(i + k) * 3 + d] = w[d] / long; }
    }
    const range = (pick: (a: number, b: number) => number, start: number) => { const out = [start, start, start]; for (let i = 0; i < spots.length; i += 1) out[i % 3] = pick(out[i % 3], spots[i]); return out; };
    reads.push({ bufferView: put(new Uint8Array(spots.buffer), 34962), componentType: 5126, count, type: 'VEC3', min: range(Math.min, Infinity), max: range(Math.max, -Infinity) });
    reads.push({ bufferView: put(new Uint8Array(ways.buffer), 34962), componentType: 5126, count, type: 'VEC3' });
    return { name: one.label, primitives: [{ attributes: { POSITION: reads.length - 2, NORMAL: reads.length - 1 }, material: looks.findIndex(([key]) => key === `${one.material}${one.colour}`) }] };
  });
  const json = strToU8(JSON.stringify({
    asset: { version: '2.0', generator: 'Qutlas' }, scene: 0, scenes: [{ nodes: skins.map((_, i) => i) }], nodes: skins.map((one, i) => ({ mesh: i, name: one.label })), meshes,
    materials: looks.map(([, one]) => ({ name: stuff[one.material].name, pbrMetallicRoughness: { baseColorFactor: [...light(one.colour), 1], metallicFactor: stuff[one.material].look.metalness, roughnessFactor: stuff[one.material].look.roughness } })),
    accessors: reads, bufferViews: views, buffers: [{ byteLength: at }],
  }));
  const pad = (4 - (json.length % 4)) % 4;
  const file = new Uint8Array(28 + json.length + pad + at);
  const head = new DataView(file.buffer);
  head.setUint32(0, 0x46546c67, true); head.setUint32(4, 2, true); head.setUint32(8, file.length, true);
  head.setUint32(12, json.length + pad, true); head.setUint32(16, 0x4e4f534a, true);
  file.set(json, 20); file.fill(32, 20 + json.length, 20 + json.length + pad);
  head.setUint32(20 + json.length + pad, at, true); head.setUint32(24 + json.length + pad, 0x004e4942, true);
  let to = 28 + json.length + pad;
  for (const chunk of chunks) { file.set(chunk, to); to += chunk.length; }
  return file;
}
