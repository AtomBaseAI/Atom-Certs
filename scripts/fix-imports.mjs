// Removes identifiers flagged "is defined but never used" from import lists.
// Usage: node scripts/fix-imports.mjs
import { execSync } from "node:child_process";
import fs from "node:fs";

let raw = "";
try {
  raw = execSync("npx eslint src -f json", { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
} catch (e) {
  // eslint exits non-zero when errors remain; stdout still holds the JSON report
  raw = String(e.stdout ?? "");
}
// eslint -f json output may include non-JSON preamble; find first '['
const start = raw.indexOf("[");
const results = JSON.parse(raw.slice(start));

let changed = 0;
for (const file of results) {
  const unused = new Set();
  for (const m of file.messages) {
    const match = (m.message ?? "").match(/^'([^']+)' is defined but never used/);
    if (match && m.severity === 1) unused.add(match[1]);
  }
  if (unused.size === 0) continue;

  let text = fs.readFileSync(file.filePath, "utf8");
  const lines = text.split("\n");

  // walk import statements (possibly multi-line) and strip unused identifiers
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const importMatch = line.match(/^import\s*\{(.*)\}\s*from\s*(.+);?\s*$/);
    const importOpen = line.match(/^import\s*\{(.*)$/);
    if (importMatch) {
      const names = importMatch[1].split(",").map((s) => s.trim()).filter(Boolean);
      const kept = names.filter((n) => {
        const bare = n.replace(/^type /, "").split(/\s+as\s+/)[0].trim();
        return !unused.has(bare);
      });
      if (kept.length !== names.length) {
        if (kept.length === 0) {
          lines[i] = "";
        } else {
          lines[i] = `import { ${kept.join(", ")} } from ${importMatch[2]};`;
        }
        changed++;
      }
    } else if (importOpen) {
      // multi-line import: collect until closing brace
      let j = i;
      let block = importOpen[1];
      while (j + 1 < lines.length && !block.includes("}")) {
        j++;
        block += "\n" + lines[j];
      }
      const fromMatch = block.match(/\}\s*from\s*(.+);?\s*$/m);
      if (!fromMatch) continue;
      const names = block.slice(block.indexOf("{") + 1, block.lastIndexOf("}")).split(",").map((s) => s.trim()).filter(Boolean);
      const kept = names.filter((n) => {
        const bare = n.replace(/^type /, "").split(/\s+as\s+/)[0].trim();
        return !unused.has(bare);
      });
      if (kept.length !== names.length) {
        if (kept.length === 0) {
          for (let k = i; k <= j; k++) lines[k] = "";
        } else {
          lines[i] = `import { ${kept.join(", ")} } from ${fromMatch[1]};`;
          for (let k = i + 1; k <= j; k++) lines[k] = "";
        }
        changed++;
      }
      i = j;
    }
  }

  fs.writeFileSync(file.filePath, lines.join("\n"));
}
console.log(`Cleaned imports in ${changed} statement(s)`);
