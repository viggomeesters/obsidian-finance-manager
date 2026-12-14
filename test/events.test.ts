import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeSettings } from "../src/config.ts";
import { applyEventProperties, backTarget, DEFAULT_STYLE, eventHeader, eventPath, eventSlug, finderUrl, markProcessed, plainPath, styleFromProfile } from "../src/events.ts";

test("names of event packages and plain notes", () => {
	assert.equal(eventSlug("2026-12-14", "budget", "December 2026"), "20261214-budget-december-2026");
	assert.equal(eventSlug("2026-12-14", "", "Second child!"), "20261214-second-child");
	assert.equal(eventSlug("2026-12-14", "", ""), "20261214-snapshot");
	assert.equal(eventPath("dossiers/money/", "20261214-budget-december-2026"), "dossiers/money/20261214-budget-december-2026/20261214-budget-december-2026.md");
	assert.equal(plainPath("Finance/Budget", "2026-12", "December: new job?"), "Finance/Budget/2026-12 December new job.md");
	assert.equal(plainPath("", "", ""), "Snapshot.md");
});

test("the event header goes back to the folder note and names the owner", () => {
	const header = eventHeader({ ...DEFAULT_STYLE, back: "Terug" }, "December 2026", "dossiers/money", "dossiers/money/20261214-budget-december-2026", "/vault (a)", "status.base#Wiki status");
	assert.equal(
		header,
		"# December 2026\n\n> [!navigation|shortcuts]\n> - [[dossiers/money/money|Terug]]\n> - [Finder](file:///vault%20%28a%29/dossiers/money/20261214-budget-december-2026)\n\n> [!event-owner]\n> **[[money]]**\n>\n> ![[status.base#Wiki status]]\n",
	);
	assert.equal(eventHeader(DEFAULT_STYLE, "T", "money", "money/x", null, ""), "# T\n\n> [!navigation|shortcuts]\n> - [[money/money|Back]]\n\n> [!event-owner]\n> **[[money]]**\n");
	assert.equal(backTarget("a/b"), "a/b/b");
	assert.equal(finderUrl("/v/", "a b"), "file:///v/a%20b");
});

test("event properties are added, never overwritten", () => {
	const fm: Record<string, unknown> = { type: "event", cssclasses: ["mine"] };
	applyEventProperties(fm, DEFAULT_STYLE, "finance-budget", "2026-12-14");
	assert.equal(fm.type, "event");
	assert.equal(fm.category, "finance-budget");
	assert.equal(fm.event_date, "2026-12-14");
	assert.equal(fm.source, "Finance Manager");
	assert.deepEqual(fm.cssclasses, ["mine", ...DEFAULT_STYLE.eventCssclasses]);
	markProcessed(fm, "dossiers/money", "2026-12-14");
	assert.equal(fm.wiki_target, "[[money]]");
});

test("the style follows a Bubble Vault profile", () => {
	assert.equal(styleFromProfile(null).profile, false);
	const style = styleFromProfile('locale = "nl"\n[activity]\nheading = "Activiteit"\n[layout]\nback = "Terug"\nfinder = "off"\n[templates]\nevent_cssclasses = ["a", "b"]\nevent_status = ""\n');
	assert.equal(style.profile, true);
	assert.equal(style.activityHeading, "Activiteit");
	assert.equal(style.back, "Terug");
	assert.equal(style.finder, false);
	assert.deepEqual(style.eventCssclasses, ["a", "b"]);
});

test("settings fall back to the defaults", () => {
	const settings = normalizeSettings({ folders: { budget: "/money/budget/" }, currency: "usd", layout: "nope", categories: [{ name: "Pay", role: "income" }, { name: "", role: "x" }] });
	assert.equal(settings.folders.budget, "money/budget");
	assert.equal(settings.folders.balance, "Finance/Balance");
	assert.equal(settings.currency, "USD");
	assert.equal(settings.layout, "auto");
	assert.deepEqual(settings.categories, [{ name: "Pay", role: "income" }]);
	assert.equal(normalizeSettings(null).categories.length, 11);
});
