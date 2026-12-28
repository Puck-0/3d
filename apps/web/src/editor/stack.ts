// The modifier stack: applied from top to bottom, and each modifier may appear more than once. No dependencies.
export type Mod = { off?: boolean } & (
  | { type: "surface"; smooth: number; crease: number }
  | { type: "deform"; twist: number; taper: number; bend: number }
  | { type: "mirror"; axis: 0 | 1 | 2; offset: number }
  | { type: "array"; count: number; x: number; y: number; z: number });
export type ModType = Mod["type"];
export const MOD_NAMES: Record<ModType, string> = { surface: "Smooth and crease", deform: "Twist, taper, bend", mirror: "Mirror", array: "Array" };

/** Single modifiers from older projects, kept readable. */
export type Legacy = {
  stack?: Mod[];
  surface?: { smooth: number; crease: number }; deform?: { twist: number; taper: number; bend: number };
  mirror?: { axis: 0 | 1 | 2; offset: number }; array?: { count: number; x: number; y: number; z: number };
};

/** The stack of a part. Old single fields become a stack in the order they were always applied. */
export function modsOf(i: Legacy): Mod[] {
  if (i.stack) return i.stack;
  return [
    ...(i.surface ? [{ type: "surface" as const, ...i.surface }] : []),
    ...(i.deform ? [{ type: "deform" as const, ...i.deform }] : []),
    ...(i.mirror ? [{ type: "mirror" as const, ...i.mirror }] : []),
    ...(i.array ? [{ type: "array" as const, ...i.array }] : []),
  ];
}

export const withStack = (stack: Mod[]) => ({ stack: stack.length ? stack : undefined, surface: undefined, deform: undefined, mirror: undefined, array: undefined });

export function newMod(type: ModType): Mod {
  switch (type) {
    case "surface": return { type, smooth: 1, crease: 36 };
    case "deform": return { type, twist: 0, taper: 0, bend: 0 };
    case "mirror": return { type, axis: 0, offset: 0.75 };
    case "array": return { type, count: 2, x: 1.25, y: 0, z: 0 };
  }
}

export function reorder(stack: Mod[], from: number, step: -1 | 1): Mod[] {
  const to = from + step;
  if (to < 0 || to >= stack.length) return stack;
  const next = stack.slice();
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** How many times the stack multiplies the triangle count through mirrors and arrays. */
export const copies = (stack: Mod[]) => stack.reduce((n, m) => m.off ? n : m.type === "mirror" ? n * 2 : m.type === "array" ? n * m.count : n, 1);

export function validStack(stack: unknown) {
  const num = (...v: unknown[]) => v.every(Number.isFinite);
  return Array.isArray(stack) && stack.length <= 16 && stack.every((m: any) =>
    (m?.off === undefined || typeof m.off === "boolean") && (
      m?.type === "surface" ? num(m.smooth, m.crease) && m.smooth >= 0 && m.smooth <= 20
        : m?.type === "deform" ? num(m.twist, m.taper, m.bend)
        : m?.type === "mirror" ? [0, 1, 2].includes(m.axis) && num(m.offset)
        : m?.type === "array" && num(m.x, m.y, m.z) && Number.isInteger(m.count) && m.count >= 1 && m.count <= 100));
}
