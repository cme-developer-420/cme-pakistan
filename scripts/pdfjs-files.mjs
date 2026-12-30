// Puts the files pdf.js needs beside its code (colour profiles, standard fonts, picture decoders, letter tables) where a browser can get them. Runs before dev and build.
import { cpSync, readFileSync, rmSync } from "node:fs";

const from = "node_modules/pdfjs-dist", { version } = JSON.parse(readFileSync(`${from}/package.json`, "utf8"));
rmSync("public/pdfjs", { recursive: true, force: true });
for (const d of ["wasm", "iccs", "standard_fonts", "cmaps"]) cpSync(`${from}/${d}`, `public/pdfjs/${version}/${d}`, { recursive: true });
