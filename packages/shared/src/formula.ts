/** Safe formula parser (no eval). Same grammar as services/api/app/formula.py. */
export type Variables = Record<string, number>;
type Node = (vars: Variables) => number;

const FUNCTIONS: Record<string, [number, (...a: number[]) => number]> = {
  sin: [1, Math.sin], cos: [1, Math.cos], tan: [1, Math.tan], sqrt: [1, Math.sqrt], abs: [1, Math.abs],
  exp: [1, Math.exp], log: [1, Math.log], floor: [1, Math.floor], min: [2, Math.min], max: [2, Math.max],
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

export class FormulaError extends Error {}

export function compileFormula(source: string, variables: readonly string[]): Node {
  if (source.length > 200) throw new FormulaError("فرمول بیش از حد طولانی است");
  const tokens: { kind: "num" | "name" | "sym"; value: string }[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_]\w*)|([-+*/^(),]))/y;
  const text = source.trimEnd();
  while (pattern.lastIndex < text.length) {
    const match = pattern.exec(text);
    if (!match) throw new FormulaError(`نویسه‌ی غیرمجاز در فرمول: ${source}`);
    if (match[1]) tokens.push({ kind: "num", value: match[1] });
    else if (match[2]) tokens.push({ kind: "name", value: match[2] });
    else tokens.push({ kind: "sym", value: match[3]! });
  }
  let index = 0;
  const peek = () => tokens[index]?.value ?? "";
  const take = (expected?: string) => {
    const token = tokens[index];
    if (!token || (expected && token.value !== expected)) throw new FormulaError(`فرمول ناقص است: ${source}`);
    index++;
    return token;
  };
  const guard = (depth: number) => {
    if (depth > 30) throw new FormulaError("فرمول بیش از حد تودرتو است");
  };

  function expr(depth: number): Node {
    guard(depth);
    let left = term(depth);
    while (peek() === "+" || peek() === "-") {
      const op = take().value;
      const a = left;
      const b = term(depth);
      left = op === "+" ? (v) => a(v) + b(v) : (v) => a(v) - b(v);
    }
    return left;
  }
  function term(depth: number): Node {
    let left = unary(depth);
    while (peek() === "*" || peek() === "/") {
      const op = take().value;
      const a = left;
      const b = unary(depth);
      left = op === "*" ? (v) => a(v) * b(v) : (v) => a(v) / b(v);
    }
    return left;
  }
  function unary(depth: number): Node {
    guard(depth);
    if (peek() === "-" || peek() === "+") {
      const op = take().value;
      const inner = unary(depth + 1);
      return op === "-" ? (v) => -inner(v) : inner;
    }
    const base = atom(depth);
    if (peek() !== "^") return base;
    take();
    const exponent = unary(depth + 1);
    return (v) => base(v) ** exponent(v);
  }
  function atom(depth: number): Node {
    const token = take();
    if (token.kind === "num") {
      const n = Number(token.value);
      return () => n;
    }
    if (token.kind === "name") {
      const name = token.value;
      if (Object.hasOwn(FUNCTIONS, name)) {
        const [arity, fn] = FUNCTIONS[name]!;
        take("(");
        const args = [expr(depth + 1)];
        for (let i = 1; i < arity; i++) {
          take(",");
          args.push(expr(depth + 1));
        }
        take(")");
        return (v) => fn(...args.map((a) => a(v)));
      }
      if (variables.includes(name)) return (v) => v[name] ?? 0;
      if (Object.hasOwn(CONSTANTS, name)) {
        const c = CONSTANTS[name]!;
        return () => c;
      }
      throw new FormulaError(`نام ناشناخته در فرمول: ${name}`);
    }
    if (token.value === "(") {
      const inner = expr(depth + 1);
      take(")");
      return inner;
    }
    throw new FormulaError(`فرمول نامعتبر است: ${source}`);
  }

  const root = expr(0);
  if (index !== tokens.length) throw new FormulaError(`فرمول نامعتبر است: ${source}`);
  return root;
}
