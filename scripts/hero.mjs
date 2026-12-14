// Renders docs/images/hero.html to docs/images/hero.png and the social preview.
//
//   node scripts/hero.mjs
//
// Needs Chrome or Chromium: set CHROME to its path when it is not on PATH.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [process.env.CHROME, "chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "/opt/pw-browsers/chromium"].filter(Boolean);
const source = join(root, "docs/images/hero.html");
const out = join(root, "docs/images/hero.png");
let done = false;
for (const chrome of candidates) {
	try {
		execFileSync(chrome, ["--headless", "--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=2", "--window-size=1280,640", `--screenshot=${out}`, pathToFileURL(source).href], { stdio: "ignore", timeout: 60000 });
		if (existsSync(out)) {
			done = true;
			break;
		}
	} catch {
		// Try the next name.
	}
}
if (!done) throw new Error("No Chrome or Chromium found; set CHROME to its path.");
copyFileSync(out, join(root, "assets/social-preview.png"));
console.log("docs/images/hero.png, assets/social-preview.png");
