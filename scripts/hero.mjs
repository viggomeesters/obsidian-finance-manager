// Renders docs/images/hero.html to docs/images/hero.png and the social preview.
//
//   node scripts/hero.mjs
//
// Needs Chrome or Chromium: set CHROME to its path when it is not on PATH.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [process.env.CHROME, "chromium", "chromium-browser", "google-chrome", "google-chrome-stable"].filter(Boolean);
const source = join(root, "docs/images/hero.html");
const out = join(root, "docs/images/hero.png");
// Rendered to a temporary file first, so a run that writes nothing cannot pass for a new picture.
const scratch = mkdtempSync(join(tmpdir(), "money-snapshots-hero-"));
const fresh = join(scratch, "hero.png");
let done = false;
const failures = [];
for (const chrome of candidates) {
	try {
		execFileSync(chrome, ["--headless", "--hide-scrollbars", "--force-device-scale-factor=2", "--window-size=1280,640", `--screenshot=${fresh}`, pathToFileURL(source).href], { stdio: "ignore", timeout: 60000 });
		if (existsSync(fresh)) {
			done = true;
			break;
		}
		failures.push(`${chrome}: wrote no picture`);
	} catch (error) {
		// A name that is not installed is not worth a line; anything else is.
		if (error.code !== "ENOENT") failures.push(`${chrome}: ${error.message}`);
	}
}
if (!done) {
	rmSync(scratch, { recursive: true, force: true });
	throw new Error(failures.length ? failures.join("\n") : "No Chrome or Chromium found; set CHROME to its path.");
}
copyFileSync(fresh, out);
rmSync(scratch, { recursive: true, force: true });
copyFileSync(out, join(root, "assets/social-preview.png"));
console.log("docs/images/hero.png, assets/social-preview.png");
