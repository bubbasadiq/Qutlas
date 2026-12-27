// A 3D file engineers can open in any CAD program (STEP, ISO 10303-21). Each part is its own solid, full size in millimetres.
// The shapes come from the kernel, so it has to be loaded first.
import type { Drawing } from './job.ts';
import { carved, realOf } from './kernel.ts';
import { curvesOf, skinOf, type Edge } from './skin.ts';
import { bitesOf, cornersIn, standing, type Solid } from './solid.ts';
import { cross, dot, minus, plus, scaled, size, type Vec } from './vec.ts';

// The round walls of a piece and of everything taken out of it or joined to it.
const roundsIn = (solid: Solid): ReturnType<typeof curvesOf> => [...(solid.made ? [] : [standing(solid)]), ...bitesOf(solid)].flatMap(curvesOf).concat([...(solid.less ?? []), ...(solid.more ?? []), ...(solid.only ?? [])].flatMap(roundsIn));

export function stepFile(drawing: Drawing, name: string, date: Date) {
  const rows: string[] = [];
  const put = (body: string) => { rows.push(`#${rows.length + 1}=${body};`); return `#${rows.length}`; };
  const n = (value: number) => { const text = Number(value.toFixed(6)).toString(); return /[.e]/.test(text) ? text.replace('e', 'E') : `${text}.`; };
  const point = (p: Vec) => put(`CARTESIAN_POINT('',(${p.map(n).join(',')}))`);
  const way = (p: Vec) => put(`DIRECTION('',(${scaled(p, 1 / size(p)).map(n).join(',')}))`);
  const frame = (at: Vec, axis: Vec, ref: Vec) => put(`AXIS2_PLACEMENT_3D('',${point(at)},${way(axis)},${way(ref)})`);

  // One solid for each lump, since a cut right across leaves two.
  const solidOf = (solid: Solid) => {
    const mesh = carved(solid);
    if (!mesh) return [];
    const points = cornersIn(mesh);
    const corners = new Map<number, string>();
    const corner = (i: number) => corners.get(i) ?? corners.set(i, put(`VERTEX_POINT('',${point(points[i])})`)).get(i)!;
    const lines = new Map<string, string>();
    // Two faces share each edge and walk it opposite ways, so it is written once.
    const edge = ({ from, to, via, back, curve }: Edge) => {
      const known = lines.get(`${to},${from},${curve ? back : ''}`);
      if (known) return put(`ORIENTED_EDGE('',*,*,${known},.F.)`);
      const run = minus(points[to], points[from]);
      const line = () => put(`LINE('',${point(points[from])},${put(`VECTOR('',${way(run)},${n(size(run))})`)})`);
      const circle = () => {
        const { middle, U, W, r } = curve!;
        const centre = plus(middle, scaled(W, dot(minus(points[from], middle), W)));
        const turn = Math.sign(dot(cross(minus(points[from], centre), minus(points[via], centre)), W));
        return put(`CIRCLE('',${frame(centre, scaled(W, turn), U)},${n(r)})`);
      };
      const made = put(`EDGE_CURVE('',${corner(from)},${corner(to)},${curve ? circle() : line()},.T.)`);
      lines.set(`${from},${to},${curve ? via : ''}`, made);
      return put(`ORIENTED_EDGE('',*,*,${made},.T.)`);
    };
    return skinOf(mesh, points, roundsIn(solid)).map((faces) => {
      const shell = faces.map(({ edges, out, curve }) => {
        const bounds = edges.map((ring, i) => put(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${put(`EDGE_LOOP('',(${ring.map(edge).join(',')}))`)},.T.)`)).join(',');
        const [{ from, via }] = edges[0];
        if (!curve) return put(`ADVANCED_FACE('',(${bounds}),${put(`PLANE('',${frame(points[from], out, minus(points[via], points[from]))})`)},.T.)`);
        const arm = minus(points[from], curve.middle);
        const outward = dot(out, minus(arm, scaled(curve.W, dot(arm, curve.W)))) > 0; // the metal is inside the curve, not round it
        return put(`ADVANCED_FACE('',(${bounds}),${put(`CYLINDRICAL_SURFACE('',${frame(curve.middle, curve.W, curve.U)},${n(curve.r)})`)},${outward ? '.T.' : '.F.'})`);
      });
      return put(`MANIFOLD_SOLID_BREP('${solid.label}',${put(`CLOSED_SHELL('',(${shell.join(',')}))`)})`);
    });
  };

  const app = put("APPLICATION_CONTEXT('automotive design')");
  put(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`);
  const title = name.replace(/[^\x20-\x7e]|'/g, '');
  const product = put(`PRODUCT('${title}','${title}','',(${put(`PRODUCT_CONTEXT('',${app},'mechanical')`)}))`);
  const shape = put(`PRODUCT_DEFINITION_SHAPE('','',${put(`PRODUCT_DEFINITION('design','',${put(`PRODUCT_DEFINITION_FORMATION('','',${product})`)},${put(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`)})`)})`);
  const mm = put('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const rad = put('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const sr = put('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const close = put(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-4),${mm},'distance_accuracy_value','')`);
  const context = put(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${close}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr}))REPRESENTATION_CONTEXT('',''))`);
  const origin = frame([0, 0, 0], [0, 0, 1], [1, 0, 0]);
  const solids = realOf(drawing).flatMap(solidOf);
  put(`SHAPE_DEFINITION_REPRESENTATION(${shape},${put(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${[origin, ...solids].join(',')}),${context})`)})`);
  return ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('Qutlas drawing'),'2;1');", `FILE_NAME('${title}','${date.toISOString().slice(0, 19)}',(''),('Qutlas'),'','','');`, "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;', ...rows, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}

// Bent parts are cut flat and folded, so their cutting file is the one to use.
export const hasStep = (drawing: Drawing) => !drawing.solids.some((solid) => solid.seam);
