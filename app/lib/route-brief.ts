// Decides which page a homepage request belongs to. One named material goes to that material's own page.
// None, or a mix, goes to the page that helps people choose a material.
const words = {
  steel: /\b(steel|metal|iron|galvani[sz]ed)\b/i,
  wood: /\b(wood|wooden|timber|plywood|hardwood|softwood)\b/i,
  granite: /\b(granite)\b/i,
};

export const briefRoutes = { steel: '/materials/steel/made', wood: '/materials/wood', granite: '/materials/granite', open: '/project' } as const;

export function routeBrief(text: string): string {
  const named = (Object.keys(words) as (keyof typeof words)[]).filter((material) => words[material].test(text));
  return named.length === 1 ? briefRoutes[named[0]] : briefRoutes.open;
}
