// Renders every slide of placas.html to <id>.png, 1080×1350, beside this file.
// Usage: node marketing/instagram/enero/export.mjs
import { chromium } from "playwright";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 1500 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(dir, "placas.html")).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);

const ids = await page.locator(".slide").evaluateAll((els) => els.map((e) => e.id));
for (const id of ids) {
  await page.locator(`#${id}`).screenshot({ path: path.join(dir, `${id}.png`) });
  console.log(`${id}.png`);
}
// Anything that spills past its slide is a layout bug, not a design choice.
const overflow = await page.locator(".slide").evaluateAll((els) =>
  els.filter((s) => [...s.querySelectorAll("*")].some((c) => { const r = c.getBoundingClientRect(), b = s.getBoundingClientRect(); return r.right > b.right + 1 || r.bottom > b.bottom + 1; })).map((s) => s.id));
if (overflow.length) console.log("SE SALE DE LA PLACA:", overflow.join(", "));
await browser.close();
