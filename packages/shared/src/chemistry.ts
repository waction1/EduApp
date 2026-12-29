import type { Vec3 } from "./types";

export interface Element { z: number; mass: number; name: string; valence: number; color: string; radius: number }
const el = (z: number, mass: number, name: string, valence: number, color: string, radius: number): Element =>
  ({ z, mass, name, valence, color, radius });

export const ELEMENTS: Record<string, Element> = {
  H: el(1, 1, "هیدروژن", 1, "#e5e7eb", 0.32), He: el(2, 4, "هلیم", 0, "#a5f3fc", 0.3),
  Li: el(3, 7, "لیتیم", 1, "#c084fc", 0.55), Be: el(4, 9, "بریلیم", 2, "#a3e635", 0.5),
  B: el(5, 11, "بور", 3, "#fda4af", 0.48), C: el(6, 12, "کربن", 4, "#4b5563", 0.5),
  N: el(7, 14, "نیتروژن", 3, "#2563eb", 0.48), O: el(8, 16, "اکسیژن", 2, "#dc2626", 0.46),
  F: el(9, 19, "فلوئور", 1, "#4ade80", 0.42), Ne: el(10, 20, "نئون", 0, "#67e8f9", 0.4),
  Na: el(11, 23, "سدیم", 1, "#8b5cf6", 0.65), Mg: el(12, 24, "منیزیم", 2, "#65a30d", 0.6),
  Al: el(13, 27, "آلومینیم", 3, "#9ca3af", 0.58), Si: el(14, 28, "سیلیسیم", 4, "#d97706", 0.56),
  P: el(15, 31, "فسفر", 3, "#f97316", 0.55), S: el(16, 32, "گوگرد", 2, "#eab308", 0.54),
  Cl: el(17, 35, "کلر", 1, "#16a34a", 0.55), Ar: el(18, 40, "آرگون", 0, "#22d3ee", 0.55),
};

export interface Bond { a: number; b: number; order: number }
export interface Molecule { atoms: { element: string; position: Vec3 }[]; bonds: Bond[] }
const atom = (element: string, x: number, y: number, z = 0) => ({ element, position: [x, y, z] as Vec3 });
const bond = (a: number, b: number, order = 1): Bond => ({ a, b, order });

export const MOLECULES: Record<string, Molecule> = {
  H2: { atoms: [atom("H", -0.45, 0), atom("H", 0.45, 0)], bonds: [bond(0, 1)] },
  O2: { atoms: [atom("O", -0.65, 0), atom("O", 0.65, 0)], bonds: [bond(0, 1, 2)] },
  N2: { atoms: [atom("N", -0.6, 0), atom("N", 0.6, 0)], bonds: [bond(0, 1, 3)] },
  H2O: { atoms: [atom("O", 0, 0.2), atom("H", -0.95, -0.55), atom("H", 0.95, -0.55)], bonds: [bond(0, 1), bond(0, 2)] },
  CO2: { atoms: [atom("C", 0, 0), atom("O", -1.45, 0), atom("O", 1.45, 0)], bonds: [bond(0, 1, 2), bond(0, 2, 2)] },
  CH4: {
    atoms: [atom("C", 0, 0), atom("H", 0.75, 0.75, 0.75), atom("H", -0.75, -0.75, 0.75),
      atom("H", -0.75, 0.75, -0.75), atom("H", 0.75, -0.75, -0.75)],
    bonds: [bond(0, 1), bond(0, 2), bond(0, 3), bond(0, 4)],
  },
  NH3: {
    atoms: [atom("N", 0, 0.35), atom("H", 0, -0.2, 1.05), atom("H", -0.92, -0.2, -0.52), atom("H", 0.92, -0.2, -0.52)],
    bonds: [bond(0, 1), bond(0, 2), bond(0, 3)],
  },
};

export function usedValence(index: number, bonds: readonly Bond[]): number {
  return bonds.reduce((sum, b) => sum + (b.a === index || b.b === index ? b.order : 0), 0);
}

/** Cycles the bond between two atoms (0→1→2→3→0), skipping orders that would exceed a valence. */
export function cycleBond(elements: readonly string[], bonds: readonly Bond[], a: number, b: number):
  { bonds: Bond[]; error: string | null } {
  if (a === b) return { bonds: [...bonds], error: "دو اتم متفاوت انتخاب کنید" };
  const same = (x: Bond) => (x.a === a && x.b === b) || (x.a === b && x.b === a);
  const order = bonds.find(same)?.order ?? 0;
  const rest = bonds.filter((x) => !same(x));
  const next = (order + 1) % 4;
  const fits = [a, b].every((i) => usedValence(i, rest) + next <= (ELEMENTS[elements[i]!]?.valence ?? 0));
  if (next !== 0 && fits) return { bonds: [...rest, { a, b, order: next }], error: null };
  if (order > 0) return { bonds: rest, error: null };
  const full = [a, b].find((i) => usedValence(i, rest) >= (ELEMENTS[elements[i]!]?.valence ?? 0))!;
  return { bonds: [...bonds], error: `ظرفیت ${ELEMENTS[elements[full]!]?.name} کامل است` };
}

export function checkMolecule(elements: readonly string[], bonds: readonly Bond[]) {
  const atoms = elements.map((symbol, i) => {
    const used = usedValence(i, bonds);
    const valence = ELEMENTS[symbol]?.valence ?? 0;
    return { symbol, used, valence, state: used === valence ? "complete" : used < valence ? "under" : "over" };
  });
  const seen = new Set([0]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const b of bonds) {
      if (seen.has(b.a) !== seen.has(b.b)) {
        seen.add(b.a).add(b.b);
        grew = true;
      }
    }
  }
  const connected = seen.size === elements.length;
  return { atoms, connected, stable: connected && atoms.every((a) => a.state === "complete") };
}

export function formulaOf(elements: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const e of elements) counts.set(e, (counts.get(e) ?? 0) + 1);
  const order = ["C", "H"];
  return [...counts.keys()]
    .sort((a, b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9) || a.localeCompare(b))
    .map((e) => e + (counts.get(e)! > 1 ? counts.get(e) : ""))
    .join("");
}

export function shells(z: number): number[] {
  const result: number[] = [];
  for (const capacity of [2, 8, 8]) {
    if (z <= 0) break;
    result.push(Math.min(z, capacity));
    z -= capacity;
  }
  return result;
}

export interface Reaction {
  equation: string;
  elements: string[];
  from: Vec3[];
  to: Vec3[];
  fromBonds: Bond[];
  toBonds: Bond[];
  note: string;
}

/** Lays molecules side by side; atom order is shared between reactants and products. */
function place(parts: [string, Vec3][]): Molecule {
  const atoms: Molecule["atoms"] = [];
  const bonds: Bond[] = [];
  for (const [name, at] of parts) {
    const molecule = MOLECULES[name]!;
    const base = atoms.length;
    for (const a of molecule.atoms) atoms.push({ element: a.element, position: a.position.map((v, i) => v + at[i]!) as Vec3 });
    for (const b of molecule.bonds) bonds.push({ a: b.a + base, b: b.b + base, order: b.order });
  }
  return { atoms, bonds };
}

function reaction(equation: string, note: string, reactants: Molecule, products: Molecule, mapping: number[]): Reaction {
  // mapping[i] = index in products of reactant atom i
  const inverse = new Map(mapping.map((p, r) => [p, r]));
  return {
    equation, note,
    elements: reactants.atoms.map((a) => a.element),
    from: reactants.atoms.map((a) => a.position),
    to: mapping.map((p) => products.atoms[p]!.position),
    fromBonds: reactants.bonds,
    toBonds: products.bonds.map((b) => ({ a: inverse.get(b.a)!, b: inverse.get(b.b)!, order: b.order })),
  };
}

export const REACTIONS: Record<string, Reaction> = {
  water: reaction("2H2 + O2 → 2H2O", "سوختن هیدروژن",
    place([["H2", [-3, 1.5, 0]], ["H2", [-3, -1.5, 0]], ["O2", [2.5, 0, 0]]]),
    place([["H2O", [-2, 0, 0]], ["H2O", [2, 0, 0]]]),
    [1, 2, 4, 5, 0, 3]),
  methane: reaction("CH4 + 2O2 → CO2 + 2H2O", "سوختن متان",
    place([["CH4", [-3.5, 0, 0]], ["O2", [1.5, 1.5, 0]], ["O2", [1.5, -1.5, 0]]]),
    place([["CO2", [0, 2, 0]], ["H2O", [-2.5, -1.2, 0]], ["H2O", [2.5, -1.2, 0]]]),
    [0, 4, 5, 7, 8, 1, 2, 3, 6]),
  salt: reaction("2Na + Cl2 → 2NaCl", "پیوند یونی؛ خط‌ها نماد جاذبه‌ی یونی‌اند",
    { atoms: [atom("Na", -3, 1.5), atom("Na", -3, -1.5), atom("Cl", 2.5, 0.65), atom("Cl", 2.5, -0.65)], bonds: [bond(2, 3)] },
    { atoms: [atom("Na", -2, 0), atom("Na", 2, 0), atom("Cl", -0.8, 0), atom("Cl", 3.2, 0)], bonds: [bond(0, 2), bond(1, 3)] },
    [0, 1, 2, 3]),
};
