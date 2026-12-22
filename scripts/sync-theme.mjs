// Generates src/app/flatly.css from the installed Bootswatch "Flatly" theme.
//
// Why trim the file?
// - The Google Fonts @import is removed because Lato is loaded through next/font.
// - Bootstrap's generated utility classes (everything from `.align-baseline` onward)
//   are removed so Tailwind stays the only utility layer. Keeping both would make
//   Bootstrap's !important spacing helpers fight Tailwind's spacing scale.
//
// Regenerate after upgrading bootswatch: npm run theme:sync
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const themeFile = resolve(root, "node_modules/bootswatch/dist/flatly/bootstrap.css");

const source = readFileSync(themeFile, "utf8")
  .replace(/^@charset "UTF-8";\r?\n/, "")
  .replace(/^@import url\("https:\/\/fonts\.googleapis\.com[^\n]*\r?\n/m, "");

const lines = source.split(/\r?\n/);
const utilitiesStart = lines.findIndex((line) => line.startsWith(".align-baseline {"));

if (utilitiesStart < 0) {
  throw new Error("Could not locate the Bootstrap utilities section in Flatly.");
}

const trimmed = lines.slice(0, utilitiesStart).join("\n").trimEnd();
const banner = [
  "/*",
  " * Generated from bootswatch/dist/flatly/bootstrap.css (Bootswatch 5.3.8 / Bootstrap 5.3.8).",
  " * The web-font import and Bootstrap's utility layer are intentionally removed.",
  " * Regenerate with: npm run theme:sync",
  " */",
  "",
].join("\n");

mkdirSync(resolve(root, "src/app"), { recursive: true });
writeFileSync(resolve(root, "src/app/flatly.css"), `${banner}${trimmed}\n`, "utf8");
console.log(`Wrote src/app/flatly.css (${trimmed.length} bytes, ${utilitiesStart} lines).`);
