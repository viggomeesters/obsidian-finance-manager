import { ItemView, Menu, Notice, setIcon, type ViewStateResult, type WorkspaceLeaf } from "obsidian";
import { colourClass, legend, lineChart, stackedBars, tipRow, type Bar, type LinePoint } from "./charts.ts";
import { LineModal, NewSnapshotModal } from "./modals.ts";
import {
	atLabel,
	balanceTotals,
	budgetSeries,
	budgetTotals,
	byCategory,
	categoryOrder,
	compareRows,
	dateKey,
	diffLines,
	effectiveBudget,
	KIND_INFO,
	parseAmount,
	storeAmount,
	parseKind,
	positionTrends,
	previousOf,
	netWorthEstimate,
	ESTIMATE_MONTHS,
	timeline,
	roleOf,
	shortMonth,
	type CompareRow,
	type Kind,
	type Line,
	type PositionTrend,
	type PositionType,
	type Role,
	type Snapshot,
} from "./model.ts";
import type MoneySnapshots from "./main.ts";

export const FINANCE_VIEW = "money-snapshots-cockpit";

type Screen = "dashboard" | "snapshots";

const SCREEN_INFO: Record<Screen, { label: string; icon: string }> = {
	dashboard: { label: "Dashboard", icon: "chart-column" },
	snapshots: { label: "Snapshots", icon: "list" },
};

const ROLE_LABEL: Record<Role, string> = { income: "Income", expense: "Fixed costs", savings: "Savings", living: "Living budget" };
const TYPE_LABEL: Record<PositionType, string> = { asset: "Assets", debt: "Debts" };

/** How many snapshots stand side by side. */
const COMPARE = 6;

interface State {
	kind: Kind;
	screen: Screen;
	selected: Partial<Record<Kind, string>>;
	/** Scenarios and incomplete snapshots put next to the timeline in the side-by-side table, by path. */
	extra: Partial<Record<Kind, string[]>>;
	/** The position whose balances over time are drawn, by key. */
	position: string | null;
}

/** Where a snapshot is listed: in the course of time, among the what-ifs or among the incomplete ones. */
type Shelf = "timeline" | "scenario" | "partial";
const SHELF_LABEL: Record<Shelf, string> = { timeline: "Timeline", scenario: "Scenarios", partial: "Incomplete" };
const shelfOf = (snapshot: Snapshot): Shelf => (snapshot.status === "scenario" ? "scenario" : snapshot.partial ? "partial" : "timeline");

/** Whether more of something is good, bad or neither. */
type Sense = "up" | "down" | null;

/** Draws the cockpit into `root` and redraws it when a snapshot changes. */
export class Cockpit {
	state: State = { kind: "budget", screen: "dashboard", selected: {}, extra: {}, position: null };
	/** Rows opened in the side-by-side table. */
	private open = new Set<string>();
	private unsubscribe: (() => void) | null = null;

	constructor(
		private readonly plugin: MoneySnapshots,
		private readonly root: HTMLElement,
		private readonly saveLayout: () => void,
	) {}

	start(): void {
		this.unsubscribe = this.plugin.onChange(() => this.render());
		this.render();
	}

	stop(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
	}

	private set(change: Partial<State>): void {
		Object.assign(this.state, change);
		this.render();
		this.saveLayout();
	}

	private select(snapshot: Snapshot): void {
		this.set({ kind: snapshot.kind, screen: "snapshots", selected: { ...this.state.selected, [snapshot.kind]: snapshot.path } });
	}

	/** True while the old screen is removed: a field that loses focus then is not saved. */
	private drawing = false;

	render(): void {
		const root = this.root;
		// An amount being typed survives a redraw: its field, text and cursor come back.
		const active = root.querySelector<HTMLInputElement>("input[data-focus]:focus");
		const typing = active ? { id: active.dataset.focus, value: active.value, start: active.selectionStart, end: active.selectionEnd } : null;
		const scroll = root.scrollTop;
		this.drawing = true;
		root.empty();
		this.drawing = false;
		root.addClass("fm-cockpit");
		this.header(root);
		const body = root.createDiv({ cls: "fm-body" });
		const snapshots = this.plugin.snapshots(this.state.kind);
		if (!this.plugin.ready) body.createDiv({ cls: "fm-empty", text: "Reading your snapshots…" });
		// Balance notes alone are enough for the assets and debts dashboard: it shows them per position.
		else if (!snapshots.length && !(this.state.kind === "balance" && this.state.screen === "dashboard" && this.plugin.series().length)) this.empty(body);
		else if (this.state.screen === "snapshots") this.snapshotScreen(body, snapshots);
		else if (this.state.kind === "budget") this.budgetDashboard(body, snapshots);
		else this.balanceDashboard(body, snapshots);
		root.scrollTop = scroll;
		if (typing) {
			const input = [...root.querySelectorAll<HTMLInputElement>("input[data-focus]")].find((i) => i.dataset.focus === typing.id);
			if (input) {
				input.value = typing.value;
				input.focus();
				input.setSelectionRange(typing.start, typing.end);
			}
		}
	}

	// --- Header ---

	private header(root: HTMLElement): void {
		const header = root.createDiv({ cls: "fm-header" });
		const tabs = header.createDiv({ cls: "fm-tabs", attr: { role: "tablist", "aria-label": "Overview" } });
		for (const kind of ["budget", "balance"] as Kind[]) {
			const info = KIND_INFO[kind];
			const active = kind === this.state.kind;
			const tab = tabs.createEl("button", { cls: ["fm-tab", active ? "is-active" : ""], attr: { role: "tab", "aria-selected": String(active), type: "button" } });
			setIcon(tab.createSpan({ cls: "fm-tab-icon" }), info.icon);
			tab.createSpan({ text: info.label });
			tab.createSpan({ cls: "fm-count", text: String(this.plugin.snapshots(kind).length) });
			tab.addEventListener("click", () => this.set({ kind }));
		}
		const bar = header.createDiv({ cls: "fm-toolbar" });
		const screens = bar.createDiv({ cls: "fm-screens", attr: { role: "group", "aria-label": "View" } });
		for (const screen of ["dashboard", "snapshots"] as Screen[]) {
			const active = screen === this.state.screen;
			const button = screens.createEl("button", { cls: ["fm-screen", active ? "is-active" : ""], attr: { "aria-pressed": String(active), type: "button" } });
			setIcon(button.createSpan(), SCREEN_INFO[screen].icon);
			button.createSpan({ text: SCREEN_INFO[screen].label });
			button.addEventListener("click", () => this.set({ screen }));
		}
		const add = bar.createEl("button", { cls: "fm-add mod-cta", attr: { type: "button" } });
		setIcon(add.createSpan(), "plus");
		add.createSpan({ text: "New snapshot" });
		add.addEventListener("click", () => this.newSnapshot(this.selected(this.plugin.snapshots(this.state.kind))));
	}

	private newSnapshot(from: Snapshot | null): void {
		const kind = this.state.kind;
		new NewSnapshotModal(this.plugin.app, this.plugin, kind, from, false, (path) => this.set({ screen: "snapshots", selected: { ...this.state.selected, [kind]: path } })).open();
	}

	private empty(body: HTMLElement): void {
		const el = body.createDiv({ cls: "fm-empty" });
		const budget = this.state.kind === "budget";
		el.createDiv({ cls: "fm-empty-title", text: budget ? "No budget snapshot yet" : "No assets and debts snapshot yet" });
		el.createDiv({
			text: budget
				? "A snapshot is your monthly budget as it stands from a certain month: income, fixed costs, savings and what is left for living. Make one now and another when something changes."
				: "A snapshot is what you own and owe on one day: savings, investments, your home, a mortgage, a loan. Make one now and another in a few months to see the trend.",
		});
		const button = el.createEl("button", { cls: "mod-cta", text: "Create the first snapshot", attr: { type: "button" } });
		button.addEventListener("click", () => this.newSnapshot(null));
	}

	// --- Shared pieces ---

	private section(parent: HTMLElement, title: string, hint?: string): HTMLElement {
		const section = parent.createDiv({ cls: "fm-section" });
		const head = section.createDiv({ cls: "fm-section-head" });
		head.createEl("h3", { text: title });
		if (hint) head.createSpan({ cls: "fm-muted", text: hint });
		return section;
	}

	private card(parent: HTMLElement, label: string, cents: number, delta: number | null, sense: Sense, sub?: string): void {
		const card = parent.createDiv({ cls: "fm-card" });
		card.createDiv({ cls: "fm-card-label", text: label });
		card.createDiv({ cls: "fm-card-value", text: this.plugin.money(cents) });
		if (delta !== null && delta !== 0) this.deltaEl(card.createDiv({ cls: "fm-card-delta" }), delta, sense);
		else if (delta === 0) card.createDiv({ cls: "fm-card-delta fm-muted", text: "No change" });
		if (sub) card.createDiv({ cls: "fm-card-sub fm-muted", text: sub });
	}

	/** `▲ +€ 150,00`, coloured only where more or less has a meaning. */
	private deltaEl(parent: HTMLElement, delta: number, sense: Sense): HTMLElement {
		const good = sense === null ? null : (delta > 0) === (sense === "up");
		const el = parent.createSpan({ cls: ["fm-delta", good === null ? "" : good ? "is-good" : "is-bad"] });
		el.createSpan({ cls: "fm-delta-arrow", text: delta > 0 ? "▲" : "▼" });
		el.createSpan({ text: this.plugin.delta(delta) });
		return el;
	}

	private badge(parent: HTMLElement, snapshot: Snapshot): void {
		if (snapshot.status === "projection") parent.createSpan({ cls: "fm-badge", text: "Projection" });
		if (snapshot.status === "scenario") parent.createSpan({ cls: "fm-badge", text: "Scenario" });
		if (snapshot.partial) parent.createSpan({ cls: "fm-badge", text: "Incomplete" });
	}

	/** ` · projection`, ` · scenario`, ` · incomplete` behind a time. */
	private marks(snapshot: Snapshot): string {
		return `${snapshot.status === "actual" ? "" : ` · ${snapshot.status}`}${snapshot.partial ? " · incomplete" : ""}`;
	}

	/** Shown where the timeline is empty: there are only scenarios or incomplete snapshots. */
	private noTimeline(body: HTMLElement): void {
		const el = body.createDiv({ cls: "fm-empty" });
		el.createDiv({ cls: "fm-empty-title", text: "Nothing in the timeline yet" });
		el.createDiv({ text: "There are only scenarios or incomplete snapshots so far. Make a complete snapshot of how things are to see totals and a trend." });
	}

	/** `Second child · from February 2027`; only the time when the name says the same. */
	private nameAndTime(snapshot: Snapshot, time: string): string {
		const same = snapshot.name.toLowerCase() === atLabel(snapshot.at, this.plugin.locale).toLowerCase();
		return same ? time.charAt(0).toUpperCase() + time.slice(1) : `${snapshot.name} · ${time}`;
	}

	/** The selected snapshot of the current kind: the chosen one, else the one that counts today, else the latest. */
	private selected(snapshots: Snapshot[]): Snapshot | null {
		if (!snapshots.length) return null;
		const chosen = snapshots.find((s) => s.path === this.state.selected[this.state.kind]);
		if (chosen) return chosen;
		const line = timeline(snapshots);
		return this.current(line.length ? line : snapshots);
	}

	/** The snapshot that counts today, else the first one ahead. */
	private current(snapshots: Snapshot[]): Snapshot {
		const today = dateKey(new Date());
		const at = snapshots[0].kind === "budget" ? today.slice(0, 7) : today;
		const past = snapshots.filter((s) => s.at <= at);
		return past.length ? past[past.length - 1] : snapshots[0];
	}

	/** The colour of a budget category: its place among the expense categories; savings share one colour. */
	private categoryColour(category: string): string {
		if (roleOf(category, this.plugin.settings.categories) === "savings") return "fm-c-savings";
		const rules = this.plugin.settings.categories.filter((r) => r.role === "expense");
		return colourClass(rules.findIndex((r) => r.name.toLowerCase() === category.trim().toLowerCase()));
	}

	// --- Budget dashboard ---

	private budgetDashboard(body: HTMLElement, all: Snapshot[]): void {
		const rules = this.plugin.settings.categories;
		const snapshots = timeline(all);
		if (!snapshots.length) {
			this.noTimeline(body);
			this.compare(body, snapshots, all);
			return;
		}
		const month = dateKey(new Date()).slice(0, 7);
		const now = effectiveBudget(snapshots, month) ?? snapshots[0];
		const before = previousOf(now, snapshots);
		const totals = budgetTotals(now.lines, rules);
		const old = before ? budgetTotals(before.lines, rules) : null;

		const head = this.section(body, now.at <= month ? "This month" : "Coming up", this.nameAndTime(now, `from ${atLabel(now.at, this.plugin.locale)}`));
		this.badge(head.querySelector(".fm-section-head") ?? head, now);
		const cards = head.createDiv({ cls: "fm-cards" });
		const versus = before ? `Compared with ${before.name}` : undefined;
		this.card(cards, "Income", totals.income, old ? totals.income - old.income : null, "up", versus);
		this.card(cards, "Fixed costs", totals.expenses, old ? totals.expenses - old.expenses : null, "down");
		this.card(cards, "Savings", totals.savings, old ? totals.savings - old.savings : null, "up");
		this.card(cards, "Free for living", totals.free, old ? totals.free - old.free : null, "up", "Income minus fixed costs and savings");
		if (totals.living > 0) this.card(cards, "Left after living budget", totals.left, old ? totals.left - old.left : null, "up", `Living budget ${this.plugin.money(totals.living)}`);

		const series = budgetSeries(snapshots, month);
		if (series.length > 1) {
			const section = this.section(body, "Where the money goes", "Per month; a snapshot counts until the next one starts, for at most a year");
			const spending = (lines: Line[]) => lines.filter((l) => ["expense", "savings"].includes(roleOf(l.category, rules)));
			const order = categoryOrder(series.flatMap((p) => spending(p.snapshot?.lines ?? []).map((l) => l.category)), rules);
			const every = series.length > 60 ? 12 : series.length > 36 ? 6 : series.length > 18 ? 3 : series.length > 9 ? 2 : 1;
			const bars: Bar[] = series.map((point, index) => {
				const snapshot = point.snapshot;
				// A gap: one empty place for all the months in which no snapshot counts.
				if (!snapshot)
					return {
						tick: "…",
						marker: 0,
						light: false,
						segments: [],
						tip: (el) => {
							el.createDiv({ cls: "fm-tip-title", text: point.through && point.through !== point.month ? `${atLabel(point.month, this.plugin.locale)} to ${atLabel(point.through, this.plugin.locale)}` : atLabel(point.month, this.plugin.locale) });
							el.createDiv({ cls: "fm-muted", text: "No snapshot counts here: the one before is more than a year old." });
						},
					};
				// The first month after a gap always says which month and year it is.
				const afterGap = index > 0 && !series[index - 1].snapshot;
				const t = budgetTotals(snapshot.lines, rules);
				const groups = byCategory(spending(snapshot.lines), order);
				return {
					tick: afterGap || index % every === 0 ? shortMonth(point.month, afterGap || index === 0 || every >= 6 || point.month.endsWith("-01"), this.plugin.locale) : "",
					marker: t.income,
					light: snapshot.status === "projection",
					segments: groups.map((g) => ({ label: g.category, cents: g.cents, colour: this.categoryColour(g.category) })),
					tip: (el) => {
						el.createDiv({ cls: "fm-tip-title", text: atLabel(point.month, this.plugin.locale) });
						el.createDiv({ cls: "fm-muted", text: `${snapshot.name}${snapshot.status === "projection" ? " · projection" : ""}` });
						tipRow(el, "Income", this.plugin.money(t.income), "fm-c-income is-line");
						for (const g of [...groups].reverse()) tipRow(el, g.category, this.plugin.money(g.cents), this.categoryColour(g.category));
						tipRow(el, "Free for living", this.plugin.money(t.free));
					},
				};
			});
			stackedBars(section, bars, (cents) => this.plugin.money(cents, true), "Fixed costs and savings per month by category, with the income as a line");
			legend(section, [
				...order.map((c) => ({ label: c, colour: this.categoryColour(c) })),
				{ label: "Income", colour: "fm-c-income", shape: "line" as const },
				...(series.some((p) => p.snapshot?.status === "projection") ? [{ label: "Projection", colour: "fm-c-other", shape: "light" as const }] : []),
			]);
		}
		this.compare(body, snapshots, all);
		this.changes(body, snapshots);
	}

	// --- Balance dashboard ---

	private balanceDashboard(body: HTMLElement, all: Snapshot[]): void {
		const snapshots = timeline(all);
		if (!snapshots.length) {
			this.noTimeline(body);
			this.estimate(body, all);
			this.positions(body, all);
			this.compare(body, snapshots, all);
			return;
		}
		const now = this.current(snapshots);
		const before = previousOf(now, snapshots);
		const totals = balanceTotals(now.lines);
		const old = before ? balanceTotals(before.lines) : null;
		const head = this.section(body, "Where you stand", this.nameAndTime(now, atLabel(now.at, this.plugin.locale)));
		this.badge(head.querySelector(".fm-section-head") ?? head, now);
		const cards = head.createDiv({ cls: "fm-cards" });
		this.card(cards, "Net worth", totals.net, old ? totals.net - old.net : null, "up", before ? `Compared with ${before.name}` : undefined);
		this.card(cards, "Assets", totals.assets, old ? totals.assets - old.assets : null, "up");
		this.card(cards, "Debts", totals.debts, old ? totals.debts - old.debts : null, "down");

		const dated = snapshots.filter((s) => s.at);
		if (dated.length > 1) {
			const section = this.section(body, "Over time");
			const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;
			const points: LinePoint[] = dated.map((s) => {
				const t = balanceTotals(s.lines);
				return {
					x: day(s.at),
					tick: shortMonth(s.at.slice(0, 7), true, this.plugin.locale),
					values: [t.net, t.assets, t.debts],
					light: s.status === "projection",
					tip: (el) => {
						el.createDiv({ cls: "fm-tip-title", text: s.name });
						el.createDiv({ cls: "fm-muted", text: `${atLabel(s.at, this.plugin.locale)}${s.status === "projection" ? " · projection" : ""}` });
						tipRow(el, "Net worth", this.plugin.money(t.net), "fm-c-net");
						tipRow(el, "Assets", this.plugin.money(t.assets), "fm-c0");
						tipRow(el, "Debts", this.plugin.money(t.debts), "fm-c1");
					},
				};
			});
			const lines = [
				{ label: "Net worth", colour: "fm-c-net" },
				{ label: "Assets", colour: "fm-c0" },
				{ label: "Debts", colour: "fm-c1" },
			];
			lineChart(section, points, lines, (cents) => this.plugin.money(cents, true), "Net worth, assets and debts per snapshot");
			legend(section, [...lines.map((l) => ({ ...l, shape: "line" as const })), ...(dated.some((s) => s.status === "projection") ? [{ label: "Open dot: projection", colour: "fm-c-other", shape: "light" as const }] : [])]);
		}
		this.estimate(body, all);
		this.positions(body, all);
		this.compare(body, snapshots, all);
		this.changes(body, snapshots);
	}

	// --- Estimate per month ---

	/** Net worth per month from every balance noted; only shown when there is more than the complete snapshots. */
	private estimate(body: HTMLElement, all: Snapshot[]): void {
		const series = this.plugin.series();
		if (!series.length && !all.some((s) => s.partial && s.status === "actual")) return;
		const months = netWorthEstimate(all, series);
		if (months.length < 3) return;
		const section = this.section(body, "Estimate per month", `The last known balance of every position, for at most ${ESTIMATE_MONTHS / 12} years after it was noted. Months in which too little is known are left out.`);
		const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;
		const long = months.length > 18;
		const newYear = (index: number) => index === 0 || months[index - 1].date.slice(0, 4) !== months[index].date.slice(0, 4);
		const points: LinePoint[] = months.map((m, index) => ({
			x: day(m.date),
			tick: !long ? shortMonth(m.date.slice(0, 7), newYear(index), this.plugin.locale) : newYear(index) ? m.date.slice(0, 4) : "",
			values: [m.net, m.assets, m.debts],
			light: false,
			// A month that was left out breaks the line.
			gap: index > 0 && day(m.date) - day(months[index - 1].date) > 31,
			tip: (el) => {
				el.createDiv({ cls: "fm-tip-title", text: atLabel(m.date.slice(0, 7), this.plugin.locale) });
				el.createDiv({ cls: "fm-muted", text: `Estimate from ${m.positions} ${m.positions === 1 ? "position" : "positions"}` });
				tipRow(el, "Net worth", this.plugin.money(m.net), "fm-c-net");
				tipRow(el, "Assets", this.plugin.money(m.assets), "fm-c0");
				tipRow(el, "Debts", this.plugin.money(m.debts), "fm-c1");
			},
		}));
		const lines = [
			{ label: "Net worth", colour: "fm-c-net" },
			{ label: "Assets", colour: "fm-c0" },
			{ label: "Debts", colour: "fm-c1" },
		];
		lineChart(section, points, lines, (cents) => this.plugin.money(cents, true), "Estimated net worth, assets and debts per month");
		legend(section, lines.map((l) => ({ ...l, shape: "line" as const })));
	}

	// --- Per position ---

	/** The balances of one position over time, from every snapshot that says how it was and from the balance series. */
	private positions(body: HTMLElement, all: Snapshot[]): void {
		const trends = positionTrends(all, this.plugin.series())
			.filter((t) => t.points.length > 0)
			.sort((a, b) => (a.type === b.type ? 0 : a.type === "asset" ? -1 : 1) || b.points[b.points.length - 1].cents - a.points[a.points.length - 1].cents);
		if (!trends.some((t) => t.points.length > 1)) return;
		const section = this.section(body, "Per position", "Every balance you noted, also from incomplete snapshots and balance notes");
		const chosen = trends.find((t) => t.key === this.state.position) ?? [...trends].sort((a, b) => b.points.length - a.points.length)[0];
		const list = section.createDiv({ cls: "fm-positions", attr: { role: "tablist", "aria-label": "Position" } });
		for (const trend of trends) {
			const active = trend.key === chosen.key;
			const last = trend.points[trend.points.length - 1];
			const chip = list.createEl("button", { cls: ["fm-pick", active ? "is-active" : ""], attr: { role: "tab", "aria-selected": String(active), type: "button" } });
			chip.createDiv({ cls: "fm-pick-name", text: trend.label });
			chip.createDiv({ cls: "fm-pick-sub", text: `${trend.type === "debt" ? "Debt" : "Asset"} · ${this.plugin.money(last.cents, true)} · ${trend.points.length}×` });
			chip.addEventListener("click", () => this.set({ position: trend.key }));
		}
		this.positionChart(section, chosen);
	}

	private positionChart(section: HTMLElement, trend: PositionTrend): void {
		const first = trend.points[0];
		const last = trend.points[trend.points.length - 1];
		const head = section.createDiv({ cls: "fm-position-head" });
		head.createSpan({ cls: "fm-position-name", text: trend.label });
		const facts = [trend.type === "debt" ? "Debt" : "Asset", trend.group, trend.owner].filter(Boolean).join(" · ");
		head.createSpan({ cls: "fm-muted", text: facts });
		const sum = section.createDiv({ cls: "fm-position-sum" });
		sum.createSpan({ text: `${this.plugin.money(last.cents)} on ${atLabel(last.date, this.plugin.locale)}` });
		if (trend.points.length > 1) {
			this.deltaEl(sum, last.cents - first.cents, trend.type === "debt" ? "down" : "up");
			sum.createSpan({ cls: "fm-muted", text: `since ${atLabel(first.date, this.plugin.locale)} (${this.plugin.money(first.cents)})` });
		}
		for (const one of this.plugin.series().filter((s) => s.key === trend.key && s.problems.length)) {
			const problems = section.createDiv({ cls: "fm-problems" });
			for (const problem of one.problems) problems.createDiv({ text: `${one.label}: ${problem}` });
		}
		if (trend.points.length < 2) return;
		const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;
		const years = last.date.slice(0, 4) !== first.date.slice(0, 4);
		// A long history names each year once, at its first balance.
		const long = years && trend.points.length > 12;
		const points: LinePoint[] = trend.points.map((p, index) => ({
			x: day(p.date),
			tick: !long ? shortMonth(p.date.slice(0, 7), true, this.plugin.locale) : index === 0 || trend.points[index - 1].date.slice(0, 4) !== p.date.slice(0, 4) ? p.date.slice(0, 4) : "",
			values: [p.cents],
			light: false,
			tip: (el) => {
				el.createDiv({ cls: "fm-tip-title", text: atLabel(p.date, this.plugin.locale) });
				if (p.note) el.createDiv({ cls: "fm-muted", text: p.note });
				tipRow(el, trend.label, this.plugin.money(p.cents), trend.type === "debt" ? "fm-c1" : "fm-c0");
			},
		}));
		lineChart(section, points, [{ label: "", colour: trend.type === "debt" ? "fm-c1" : "fm-c0" }], (cents) => this.plugin.money(cents, true), `The balance of ${trend.label} over time`);
	}

	// --- Side by side ---

	/** The latest snapshots of the timeline side by side, followed by the scenarios and incomplete snapshots you add. */
	private compare(body: HTMLElement, line: Snapshot[], all: Snapshot[]): void {
		const kind = this.state.kind;
		const rules = this.plugin.settings.categories;
		const base = line.slice(-COMPARE);
		const others = all.filter((s) => shelfOf(s) !== "timeline");
		const added = (this.state.extra[kind] ?? []).map((path) => others.find((s) => s.path === path)).filter((s): s is Snapshot => !!s);
		const snapshots = [...base, ...added];
		if (!snapshots.length && !others.length) return;
		const section = this.section(body, "Side by side", line.length > COMPARE ? `The latest ${COMPARE} of ${line.length} snapshots in the timeline. Click a row to open it.` : "Click a row to open it.");
		if (others.length) {
			const bar = section.createDiv({ cls: "fm-extra" });
			const setExtra = (paths: string[]) => this.set({ extra: { ...this.state.extra, [kind]: paths } });
			for (const snapshot of added) {
				const chip = bar.createEl("button", { cls: "fm-chip", attr: { type: "button", "aria-label": `Remove ${snapshot.name} from the comparison` } });
				chip.createSpan({ text: snapshot.name });
				setIcon(chip.createSpan(), "x");
				chip.addEventListener("click", () => setExtra(added.filter((s) => s.path !== snapshot.path).map((s) => s.path)));
			}
			const free = others.filter((s) => !added.includes(s));
			if (free.length) {
				const select = bar.createEl("select", { cls: "dropdown", attr: { "aria-label": "Add a scenario or an incomplete snapshot to the comparison" } });
				select.createEl("option", { value: "", text: added.length ? "Add another…" : "Compare with a scenario…" });
				for (const snapshot of [...free].reverse()) select.createEl("option", { value: snapshot.path, text: `${snapshot.name}${snapshot.at ? ` · ${kind === "budget" ? shortMonth(snapshot.at, true, this.plugin.locale) : snapshot.at}` : ""}${snapshot.partial ? " · incomplete" : ""}` });
				select.addEventListener("change", () => {
					if (select.value) setExtra([...added.map((s) => s.path), select.value]);
				});
			}
		}
		if (!snapshots.length) return;
		// What a column is compared with: the one before it. An added scenario is compared with the snapshot of the
		// timeline that counts in its month, as on the snapshots screen, when that one is shown. An incomplete
		// snapshot is compared with nothing: its totals miss lines.
		const references = snapshots.map((snapshot, index) => {
			if (index < base.length) return index - 1;
			if (snapshot.partial) return -1;
			const before = previousOf(snapshot, all);
			return before ? base.findIndex((s) => s.path === before.path) : -1;
		});
		const reference = (index: number) => references[index] ?? -1;
		const table = section.createDiv({ cls: "fm-table-wrap" }).createEl("table", { cls: "fm-table" });
		const headRow = table.createEl("thead").createEl("tr");
		headRow.createEl("th", { text: "" });
		for (const snapshot of snapshots) {
			const th = headRow.createEl("th", { cls: "fm-num" });
			const link = th.createEl("button", { cls: "fm-link", text: snapshot.name, attr: { type: "button", "aria-label": `Open snapshot ${snapshot.name}` } });
			link.addEventListener("click", () => this.select(snapshot));
			const sub = th.createDiv({ cls: "fm-muted fm-th-sub", text: snapshot.at ? (kind === "budget" ? shortMonth(snapshot.at, true, this.plugin.locale) : snapshot.at) : "No date" });
			sub.appendText(this.marks(snapshot));
		}
		const tbody = table.createEl("tbody");
		const cells = (tr: HTMLElement, values: (number | null)[], sense: Sense) => {
			for (const [index, value] of values.entries()) {
				const td = tr.createEl("td", { cls: "fm-num" });
				if (value === null) {
					td.createSpan({ cls: "fm-muted", text: "–" });
					continue;
				}
				td.createDiv({ text: this.plugin.money(value) });
				const before = reference(index) >= 0 ? (values[reference(index)] ?? 0) : null;
				if (before !== null && value !== before) this.deltaEl(td.createDiv({ cls: "fm-cell-delta" }), value - before, sense);
			}
		};
		const total = (label: string, values: number[], sense: Sense) => {
			const tr = tbody.createEl("tr", { cls: "fm-row-total" });
			tr.createEl("th", { text: label, attr: { scope: "row" } });
			cells(tr, values, sense);
		};
		const group = (id: string, label: string, rows: CompareRow[], sense: Sense, colour?: string) => {
			const open = this.open.has(id);
			const tr = tbody.createEl("tr", { cls: "fm-row-group" });
			const th = tr.createEl("th", { attr: { scope: "row" } });
			const toggle = th.createEl("button", { cls: "fm-toggle", attr: { type: "button", "aria-expanded": String(open) } });
			setIcon(toggle.createSpan({ cls: "fm-toggle-icon" }), open ? "chevron-down" : "chevron-right");
			if (colour) toggle.createSpan({ cls: ["fm-swatch", colour] });
			toggle.createSpan({ text: label });
			toggle.createSpan({ cls: "fm-count", text: String(rows.length) });
			const flip = () => {
				if (open) this.open.delete(id);
				else this.open.add(id);
				this.render();
			};
			tr.addEventListener("click", flip);
			toggle.addEventListener("click", (event) => {
				event.stopPropagation();
				flip();
			});
			cells(tr, snapshots.map((_, i) => (rows.some((r) => r.cents[i] !== null) ? rows.reduce((sum, r) => sum + (r.cents[i] ?? 0), 0) : null)), sense);
			if (!open) return;
			for (const row of rows) {
				const line = tbody.createEl("tr", { cls: "fm-row-line" });
				line.createEl("th", { text: row.label, attr: { scope: "row" } });
				cells(line, row.cents, sense);
			}
		};
		const rows = compareRows(snapshots);
		if (kind === "budget") {
			const totals = snapshots.map((s) => budgetTotals(s.lines, rules));
			total("Income", totals.map((t) => t.income), "up");
			total("Fixed costs", totals.map((t) => t.expenses), "down");
			total("Savings", totals.map((t) => t.savings), "up");
			total("Free for living", totals.map((t) => t.free), "up");
			const categories = categoryOrder(rows.map((r) => r.category), rules);
			if (rows.some((r) => !r.category)) categories.push("");
			for (const category of categories) {
				const role = roleOf(category, rules);
				const mine = rows.filter((r) => r.category.toLowerCase() === category.toLowerCase());
				group(`budget:${category.toLowerCase()}`, category || "No category", mine, role === "expense" ? "down" : role === "living" ? null : "up", role === "income" || role === "living" ? undefined : this.categoryColour(category));
			}
		} else {
			const totals = snapshots.map((s) => balanceTotals(s.lines));
			total("Net worth", totals.map((t) => t.net), "up");
			for (const type of ["asset", "debt"] as PositionType[]) {
				total(TYPE_LABEL[type], totals.map((t) => (type === "asset" ? t.assets : t.debts)), type === "asset" ? "up" : "down");
				const typed = rows.filter((r) => r.type === type);
				for (const name of categoryOrder(typed.map((r) => r.category), []))
					group(`balance:${type}:${name.toLowerCase()}`, name, typed.filter((r) => r.category.toLowerCase() === name.toLowerCase()), type === "asset" ? "up" : "down");
				const loose = typed.filter((r) => !r.category);
				if (loose.length) group(`balance:${type}:`, "No group", loose, type === "asset" ? "up" : "down");
			}
		}
	}

	// --- Changes ---

	private changes(body: HTMLElement, all: Snapshot[]): void {
		if (all.length < 2) return;
		const rules = this.plugin.settings.categories;
		const section = this.section(body, "What changed", "From one snapshot to the next, largest first");
		const steps = all.slice(-4);
		for (let i = steps.length - 1; i > 0; i--) {
			const after = steps[i];
			const before = steps[i - 1];
			const changes = diffLines(before.lines, after.lines);
			const block = section.createDiv({ cls: "fm-change-block" });
			const title = block.createDiv({ cls: "fm-change-title" });
			title.createSpan({ text: `${after.name} ` });
			title.createSpan({ cls: "fm-muted", text: `compared with ${before.name}` });
			if (!changes.length) {
				block.createDiv({ cls: "fm-muted", text: "The same lines and amounts." });
				continue;
			}
			const list = block.createDiv({ cls: "fm-changes" });
			for (const change of changes.slice(0, 8)) {
				const row = list.createDiv({ cls: "fm-change" });
				const name = row.createDiv({ cls: "fm-change-name" });
				name.createSpan({ text: change.label });
				name.createSpan({ cls: "fm-muted", text: change.before === null ? " · new" : change.after === null ? " · gone" : "" });
				row.createDiv({ cls: "fm-muted fm-change-from", text: change.before === null || change.after === null ? "" : `${this.plugin.money(change.before)} → ${this.plugin.money(change.after)}` });
				let sense: Sense = null;
				if (this.state.kind === "budget") {
					const role = roleOf(change.category, rules);
					sense = role === "expense" ? "down" : role === "living" ? null : "up";
				} else sense = (after.lines.find((l) => l.key === change.key) ?? before.lines.find((l) => l.key === change.key))?.type === "debt" ? "down" : "up";
				this.deltaEl(row.createDiv({ cls: "fm-change-delta" }), change.delta, sense);
			}
			if (changes.length > 8) block.createDiv({ cls: "fm-muted", text: `And ${changes.length - 8} smaller ${changes.length - 8 === 1 ? "change" : "changes"}.` });
		}
	}

	// --- Snapshots ---

	private snapshotScreen(body: HTMLElement, snapshots: Snapshot[]): void {
		const selected = this.selected(snapshots);
		if (!selected) return;
		const kind = selected.kind;
		const rules = this.plugin.settings.categories;
		const shelf = shelfOf(selected);
		const shelves = (["timeline", "scenario", "partial"] as Shelf[]).map((id) => ({ id, snapshots: snapshots.filter((s) => shelfOf(s) === id) })).filter((s) => s.snapshots.length);
		if (shelves.length > 1) {
			const bar = body.createDiv({ cls: "fm-shelves", attr: { role: "group", "aria-label": "Kind of snapshot" } });
			for (const one of shelves) {
				const active = one.id === shelf;
				const button = bar.createEl("button", { cls: ["fm-screen", active ? "is-active" : ""], attr: { "aria-pressed": String(active), type: "button" } });
				button.createSpan({ text: SHELF_LABEL[one.id] });
				button.createSpan({ cls: "fm-count", text: String(one.snapshots.length) });
				button.addEventListener("click", () => this.select(one.id === "timeline" ? this.current(one.snapshots) : one.snapshots[one.snapshots.length - 1]));
			}
		}
		const picker = body.createDiv({ cls: "fm-picker", attr: { role: "tablist", "aria-label": "Snapshot" } });
		for (const snapshot of snapshots.filter((s) => shelfOf(s) === shelf).reverse()) {
			const active = snapshot.path === selected.path;
			const chip = picker.createEl("button", { cls: ["fm-pick", active ? "is-active" : ""], attr: { role: "tab", "aria-selected": String(active), type: "button" } });
			chip.createDiv({ cls: "fm-pick-name", text: snapshot.name });
			const sub = chip.createDiv({ cls: "fm-pick-sub", text: snapshot.at ? (kind === "budget" ? `From ${shortMonth(snapshot.at, true, this.plugin.locale)}` : atLabel(snapshot.at, this.plugin.locale)) : "No date" });
			if (snapshot.status === "projection") sub.appendText(" · projection");
			chip.addEventListener("click", () => this.select(snapshot));
		}
		const chosen = picker.querySelector<HTMLElement>(".is-active");
		if (chosen) picker.scrollLeft = chosen.offsetLeft - picker.offsetLeft - (picker.clientWidth - chosen.offsetWidth) / 2;

		const panel = body.createDiv({ cls: "fm-section" });
		const head = panel.createDiv({ cls: "fm-snapshot-head" });
		const title = head.createDiv({ cls: "fm-snapshot-title" });
		title.createEl("h3", { text: selected.name });
		this.badge(title, selected);
		const next = timeline(snapshots).find((s) => s.at > selected.at);
		const period =
			shelf === "scenario"
				? `A scenario${selected.at ? ` for ${atLabel(selected.at, this.plugin.locale)}` : ""}. It does not count in the timeline; put it next to it under Side by side.`
				: shelf === "partial"
					? `Incomplete${selected.at ? `, ${atLabel(selected.at, this.plugin.locale)}` : ""}. It does not count in the totals over time.`
					: kind === "budget"
				? selected.at
					? `Counts from ${atLabel(selected.at, this.plugin.locale)}${next ? ` until ${next.name} starts in ${atLabel(next.at, this.plugin.locale)}` : ""}`
					: "No first month yet"
				: selected.at
					? `Balances on ${atLabel(selected.at, this.plugin.locale)}`
					: "No date yet";
		title.createDiv({ cls: "fm-muted", text: period });
		const actions = head.createDiv({ cls: "fm-actions" });
		const action = (label: string, icon: string, run: () => void) => {
			const button = actions.createEl("button", { cls: "fm-chip", attr: { type: "button" } });
			setIcon(button.createSpan(), icon);
			button.createSpan({ text: label });
			button.addEventListener("click", run);
		};
		action("Edit", "pencil", () => new NewSnapshotModal(this.plugin.app, this.plugin, kind, selected, true).open());
		action("Copy to new", "copy-plus", () => this.newSnapshot(selected));
		action("Open note", "file-text", () => void this.plugin.openNote(selected.path));

		if (selected.problems.length) {
			const problems = panel.createDiv({ cls: "fm-problems" });
			for (const problem of selected.problems) problems.createDiv({ text: problem });
		}

		const before = previousOf(selected, snapshots);
		// The totals of an incomplete snapshot miss lines, so only its lines are compared.
		const whole = !selected.partial;
		const cards = panel.createDiv({ cls: "fm-cards is-compact" });
		if (kind === "budget") {
			const t = budgetTotals(selected.lines, rules);
			const o = before && whole ? budgetTotals(before.lines, rules) : null;
			this.card(cards, "Income", t.income, o ? t.income - o.income : null, "up");
			this.card(cards, "Fixed costs", t.expenses, o ? t.expenses - o.expenses : null, "down");
			this.card(cards, "Savings", t.savings, o ? t.savings - o.savings : null, "up");
			this.card(cards, "Free for living", t.free, o ? t.free - o.free : null, "up");
		} else {
			const t = balanceTotals(selected.lines);
			const o = before && whole ? balanceTotals(before.lines) : null;
			this.card(cards, "Net worth", t.net, o ? t.net - o.net : null, "up");
			this.card(cards, "Assets", t.assets, o ? t.assets - o.assets : null, "up");
			this.card(cards, "Debts", t.debts, o ? t.debts - o.debts : null, "down");
		}
		if (before) panel.createDiv({ cls: "fm-muted fm-versus", text: `Changes are compared with ${before.name}.` });

		const old = new Map((before?.lines ?? []).map((l) => [l.key, l]));
		const lines = panel.createDiv({ cls: "fm-lines" });
		const groupEl = (label: string, sub: string, cents: number, preset: { category?: string; type?: PositionType }, items: Line[], sense: Sense, colour?: string) => {
			const group = lines.createDiv({ cls: "fm-group" });
			const top = group.createDiv({ cls: "fm-group-head" });
			const name = top.createDiv({ cls: "fm-group-name" });
			if (colour) name.createSpan({ cls: ["fm-swatch", colour] });
			name.createSpan({ text: label });
			if (sub) name.createSpan({ cls: "fm-muted", text: sub });
			top.createDiv({ cls: "fm-group-sum", text: this.plugin.money(cents) });
			const add = top.createEl("button", { cls: "fm-icon-button", attr: { type: "button", "aria-label": `Add a ${KIND_INFO[kind].line.toLowerCase()} to ${label}` } });
			setIcon(add, "plus");
			add.addEventListener("click", () => new LineModal(this.plugin.app, this.plugin, selected, null, preset).open());
			for (const line of items) this.lineRow(group, selected, line, old.get(line.key) ?? null, !!before, sense);
		};
		if (kind === "budget") {
			for (const g of byCategory(selected.lines, categoryOrder(selected.lines.map((l) => l.category), rules))) {
				const role = roleOf(g.category, rules);
				groupEl(g.category || "No category", ROLE_LABEL[role].toLowerCase() === g.category.toLowerCase() ? "" : ROLE_LABEL[role], g.cents, { category: g.category }, g.lines, role === "expense" ? "down" : role === "living" ? null : "up", role === "income" || role === "living" ? undefined : this.categoryColour(g.category));
			}
		} else {
			for (const type of ["asset", "debt"] as PositionType[]) {
				const typed = selected.lines.filter((l) => l.type === type);
				for (const g of byCategory(typed, categoryOrder(typed.map((l) => l.category), []))) groupEl(g.category || "No group", TYPE_LABEL[type], g.cents, { category: g.category, type }, g.lines, type === "asset" ? "up" : "down");
			}
		}
		const gone = [...old.values()].filter((l) => !selected.lines.some((n) => n.key === l.key));
		if (gone.length && whole) panel.createDiv({ cls: "fm-muted fm-gone", text: `No longer here: ${gone.map((l) => `${l.label} (${this.plugin.money(l.cents)})`).join(", ")}.` });
		const add = panel.createEl("button", { cls: "fm-chip fm-add-line", attr: { type: "button" } });
		setIcon(add.createSpan(), "plus");
		add.createSpan({ text: `Add ${KIND_INFO[kind].line.toLowerCase()}` });
		add.addEventListener("click", () => new LineModal(this.plugin.app, this.plugin, selected, null).open());
	}

	private lineRow(parent: HTMLElement, snapshot: Snapshot, line: Line, before: Line | null, compared: boolean, sense: Sense): void {
		const row = parent.createDiv({ cls: "fm-line-row" });
		const edit = () => new LineModal(this.plugin.app, this.plugin, snapshot, line).open();
		const name = row.createEl("button", { cls: "fm-line-name", attr: { type: "button", "aria-label": `Edit ${line.label}` } });
		name.createSpan({ text: line.label });
		const sub = [line.owner, line.note].filter(Boolean).join(" · ");
		if (sub) name.createSpan({ cls: "fm-muted fm-line-sub", text: sub });
		name.addEventListener("click", edit);
		const delta = row.createDiv({ cls: "fm-line-delta" });
		if (compared && !before) delta.createSpan({ cls: "fm-badge", text: "New" });
		else if (before && before.cents !== line.cents) this.deltaEl(delta, line.cents - before.cents, sense);
		const input = row.createEl("input", { cls: "fm-amount", attr: { type: "text", inputmode: "decimal", "aria-label": `Amount of ${line.label}` } });
		const shown = this.plugin.money(line.cents);
		input.value = shown;
		input.dataset.focus = `${snapshot.path}|${line.key}`;
		// The field shows the amount as money and is edited as a plain number, which reads the same in every language.
		const plain = storeAmount(line.cents);
		input.addEventListener("focus", () => {
			if (input.value === shown) input.value = plain;
			input.select();
		});
		input.addEventListener("keydown", (event) => {
			// Enter saves and moves to the next amount, as in a spreadsheet.
			if (event.key === "Enter") {
				event.preventDefault();
				const all = [...this.root.querySelectorAll<HTMLInputElement>("input.fm-amount")];
				const next = all[all.indexOf(input) + 1];
				if (next) next.focus();
				else input.blur();
			}
			if (event.key === "Escape") {
				input.value = shown;
				input.blur();
			}
		});
		// Saved when the field is left, by what it holds: a redraw while typing loses nothing.
		input.addEventListener("blur", () => {
			if (this.drawing || !input.isConnected) return;
			const typed = input.value;
			input.value = shown;
			if (typed === shown || typed === plain) return;
			const cents = parseAmount(typed);
			if (cents === null) {
				new Notice("That amount is not a number.");
				return;
			}
			if (cents === line.cents) return;
			input.value = this.plugin.money(cents);
			void this.plugin.editLines(snapshot.path, (lines) => lines.map((l) => (l.key === line.key ? { ...l, cents } : l)));
		});
		const more = row.createEl("button", { cls: "fm-icon-button", attr: { type: "button", "aria-label": `More for ${line.label}` } });
		setIcon(more, "more-horizontal");
		more.addEventListener("click", (event) => {
			const menu = new Menu();
			menu.addItem((item) => item.setTitle("Edit").setIcon("pencil").onClick(edit));
			menu.addItem((item) =>
				item
					.setTitle("Remove from this snapshot")
					.setIcon("trash-2")
					.onClick(() => void this.plugin.editLines(snapshot.path, (lines) => lines.filter((l) => l.key !== line.key), `${line.label}: removed`)),
			);
			menu.showAtMouseEvent(event);
		});
	}
}

export class FinanceView extends ItemView {
	private cockpit: Cockpit;

	constructor(
		leaf: WorkspaceLeaf,
		plugin: MoneySnapshots,
	) {
		super(leaf);
		this.cockpit = new Cockpit(plugin, this.contentEl, () => this.app.workspace.requestSaveLayout());
	}

	getViewType(): string {
		return FINANCE_VIEW;
	}

	getDisplayText(): string {
		return "Money Snapshots";
	}

	getIcon(): string {
		return "wallet";
	}

	async onOpen(): Promise<void> {
		this.cockpit.start();
	}

	async onClose(): Promise<void> {
		this.cockpit.stop();
	}

	getState(): Record<string, unknown> {
		return { ...this.cockpit.state };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const raw = typeof state === "object" && state !== null ? (state as Record<string, unknown>) : {};
		const kind = parseKind(raw.kind);
		if (kind) this.cockpit.state.kind = kind;
		if (raw.screen === "dashboard" || raw.screen === "snapshots") this.cockpit.state.screen = raw.screen;
		if (typeof raw.position === "string") this.cockpit.state.position = raw.position;
		if (typeof raw.extra === "object" && raw.extra !== null) {
			const extra = raw.extra as Record<string, unknown>;
			for (const k of ["budget", "balance"] as Kind[]) {
				const paths = extra[k];
				if (Array.isArray(paths)) this.cockpit.state.extra[k] = paths.filter((p): p is string => typeof p === "string");
			}
		}
		if (typeof raw.selected === "object" && raw.selected !== null) {
			const selected = raw.selected as Record<string, unknown>;
			for (const k of ["budget", "balance"] as Kind[]) {
				const path = selected[k];
				if (typeof path === "string") this.cockpit.state.selected[k] = path;
			}
		}
		this.cockpit.render();
		await super.setState(state, result);
	}
}
