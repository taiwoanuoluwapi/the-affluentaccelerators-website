import { layout } from "./layout.mjs";
import { mkdir, cp, rm, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const root = new URL("../", import.meta.url).pathname;
const out = resolve(root, "public-preview-dist");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const files = [
  "index.html",
  "consulting.html",
  "contact.html",
  "terms.html",
  "privacy.html",
  "404.html",
  "admin.html",
  "application.html",
  "booking.html",
  "careers.html",
  "checkout.html",
  "events.html",
  "forms.html",
  "interest.html",
  "product.html",
  "program.html",
  "survey.html",
  "preview-config.js",
  "preview.js",
];
for (const file of files) {
  if (file.endsWith(".html"))
    await writeFile(
      resolve(out, file),
      layout(await readFile(resolve(root, file), "utf8")),
    );
  else await cp(resolve(root, file), resolve(out, file));
}
await cp(resolve(root, "preview-assets"), resolve(out, "preview-assets"), {
  recursive: true,
});
await cp(resolve(root, "images"), resolve(out, "images"), { recursive: true });
await import("node:fs/promises").then((fs) =>
  fs.writeFile(resolve(out, "robots.txt"), "User-agent: *\nDisallow: /\n"),
);
console.log(
  "Isolated static preview built. Legacy Apps Script, tests and source are not published.",
);
