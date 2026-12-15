// Counts type assertions (`x as T`, `<T>x`, `x!`) in src/, ignoring `as const`. Run: npx tsx scripts/count-casts.ts [--list]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (p.includes("src/data")) return [];
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") && !p.endsWith(".d.ts") ? [p] : [];
  });
}

const list = process.argv.includes("--list");
const counts = { as: 0, nonNull: 0, asUnknown: 0 };
for (const f of files("src")) {
  const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.ES2022, true);
  const visit = (n: ts.Node): void => {
    if (ts.isAsExpression(n) && !(ts.isTypeReferenceNode(n.type) && n.type.typeName.getText() === "const")) {
      counts.as++;
      if (n.expression.getText().endsWith("as unknown") || ts.isAsExpression(n.expression)) counts.asUnknown++;
      if (list)
        console.log(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}  ${n.getText().slice(0, 90)}`);
    }
    if (ts.isNonNullExpression(n)) counts.nonNull++;
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
console.log(JSON.stringify(counts));
