# Screenshots

![The budget dashboard: key figures for this month and a chart of fixed costs per month by category](images/budget-dashboard.png)

Every picture in the README comes from the running plugin in an empty test vault, filled by a script with an invented household (Robin and Sam). Regenerate them after a visible change.

| File | Shows |
| --- | --- |
| `images/budget-dashboard.png` | The monthly budget dashboard. |
| `images/side-by-side.png` | Snapshots side by side, with the Children category opened. |
| `images/budget-snapshot.png` | The snapshot *Second child* with its lines. |
| `images/balance-dashboard.png` | The assets and debts dashboard. |
| `images/hero.png` | The hero at the top of the README, made from `images/hero.html`. |
| `../assets/social-preview.png` | The same picture, for the repository's social preview. |

## 1. A test vault

```bash
npm ci && npm run build
mkdir -p ~/money-snapshots-demo/.obsidian/plugins/money-snapshots
cp main.js manifest.json styles.css ~/money-snapshots-demo/.obsidian/plugins/money-snapshots/
```

Start Obsidian with a debugging port, open `~/money-snapshots-demo` as a vault, and enable Money Snapshots under Settings → Community plugins.

```bash
obsidian --remote-debugging-port=9333
```

Use a dark theme, the default one.

## 2. The screenshots

```bash
node scripts/screenshots.mjs
```

The script makes the household in the folder `Demo household` (four budget snapshots, four for assets and debts), sets the window to 1180 × 860 at double density and writes the four pictures to `docs/images/`. It needs no packages. It refuses a vault that has snapshots of its own, and on a second run it uses the household that is there. The chart runs to the current month, so a later run shows more months.

## 3. The hero

```bash
node scripts/hero.mjs
```

This renders `docs/images/hero.html` (1280 × 640, with the budget dashboard in it) with Chrome or Chromium; set `CHROME` to its path when it is not on `PATH`. Change the words in the HTML file, never in the picture. Upload `assets/social-preview.png` by hand under the repository's Settings → General → Social preview.
