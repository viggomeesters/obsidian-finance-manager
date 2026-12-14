// The settings and their defaults, free of Obsidian.
import { cleanFolder } from "./events.ts";
import { DEFAULT_CATEGORIES, parseCategories, categoriesText, type CategoryRule, type Kind } from "./model.ts";

/** auto: event packages in a vault with a Bubble Vault profile, plain notes elsewhere. */
export type Layout = "auto" | "plain" | "events";

export interface FinanceSettings {
	/** Where new snapshots go; existing ones are found by their `finance` property, wherever they are. */
	folders: Record<Kind, string>;
	/** The word after the date in an event package's name. */
	prefixes: Record<Kind, string>;
	layout: Layout;
	/** ISO 4217, such as EUR. */
	currency: string;
	categories: CategoryRule[];
}

export const DEFAULT_SETTINGS: FinanceSettings = {
	folders: { budget: "Finance/Budget", balance: "Finance/Balance" },
	prefixes: { budget: "budget", balance: "balance" },
	layout: "auto",
	currency: "EUR",
	categories: DEFAULT_CATEGORIES,
};

const record = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});
const string = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);

export function cleanCurrency(value: string): string | null {
	const code = value.trim().toUpperCase();
	return /^[A-Z]{3}$/.test(code) ? code : null;
}

/** Settings from whatever `data.json` holds; anything missing or wrong becomes the default. */
export function normalizeSettings(data: unknown): FinanceSettings {
	const raw = record(data);
	const folders = record(raw.folders);
	const prefixes = record(raw.prefixes);
	const rules = Array.isArray(raw.categories)
		? parseCategories(
				raw.categories
					.map((c) => record(c))
					.map((c) => `${string(c.name, "")} = ${string(c.role, "expense")}`)
					.join("\n"),
			)
		: [];
	return {
		folders: {
			budget: cleanFolder(string(folders.budget, DEFAULT_SETTINGS.folders.budget)),
			balance: cleanFolder(string(folders.balance, DEFAULT_SETTINGS.folders.balance)),
		},
		prefixes: {
			budget: string(prefixes.budget, DEFAULT_SETTINGS.prefixes.budget).trim(),
			balance: string(prefixes.balance, DEFAULT_SETTINGS.prefixes.balance).trim(),
		},
		layout: raw.layout === "plain" || raw.layout === "events" ? raw.layout : "auto",
		currency: cleanCurrency(string(raw.currency, "")) ?? DEFAULT_SETTINGS.currency,
		categories: rules.length ? rules : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
	};
}

export { categoriesText, parseCategories };
