// Renders a model script without a phone, so whoever writes the code (person or AI) can look at the result.
// Usage: (cd apps/web && npm run build && npx vite preview --port 4173 &)
//        node scripts/render.mjs model.rhai out-directory
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require("playwright"); } catch { playwright = require(process.env.PLAYWRIGHT_PATH || "/usr/lib/node_modules/playwright"); }

const [file, out = "renders"] = process.argv.slice(2);
if (!file) { console.error("usage: node scripts/render.mjs model.rhai [outdir]"); process.exit(1); }
mkdirSync(out, { recursive: true });
const browser = await playwright.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 900, height: 800 }, acceptDownloads: true });
page.setDefaultTimeout(600000);
page.on("pageerror", e => console.error("page error:", e.message));
await page.addInitScript(code => { localStorage.clear(); localStorage.setItem("studio.code", code); }, readFileSync(file, "utf8"));
await page.goto(process.env.APP_URL || "http://localhost:4173");
await page.getByRole("button", { name: "Code", exact: true }).click();
const started = Date.now();
await page.getByRole("button", { name: "Run" }).click();
const dialog = page.getByRole("dialog");
await Promise.race([
  dialog.waitFor({ state: "hidden" }),
  page.waitForFunction(() => { const t = document.querySelector('[role=status]')?.textContent; return t && !t.startsWith("Running"); }),
]);
if (await dialog.isVisible()) { console.error("script failed:", await page.getByRole("status").textContent()); await browser.close(); process.exit(1); }
await page.waitForTimeout(1500);
console.log(`built in ${((Date.now() - started) / 1000).toFixed(1)}s`);
await page.screenshot({ path: `${out}/app.png` });
for (const [button, name] of [["4 views", "review"], ["Photo", "photo"]]) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  await download.saveAs(`${out}/${name}.png`);
}
await browser.close();
