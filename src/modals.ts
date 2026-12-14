import { Modal, Notice, Setting, type App } from "obsidian";
import { atLabel, cleanCell, dateKey, isDate, isMonth, KIND_INFO, newKey, nextMonth, parseAmount, parseStatus, storeAmount, type Kind, type Line, type PositionType, type Snapshot, type Status } from "./model.ts";
import type MoneySnapshots from "./main.ts";

function onEnter(input: HTMLInputElement, run: () => void): void {
	input.addEventListener("keydown", (event) => {
		if (event.key === "Enter" && !event.isComposing) {
			event.preventDefault();
			run();
		}
	});
}

/** A new snapshot, or the name, time and status of an existing one. */
export class NewSnapshotModal extends Modal {
	private name: string;
	private at: string;
	private status: Status;
	private partial = false;
	private copy = true;
	/** True until the name is typed by hand: it then follows the month or date. */
	private autoName = true;
	private nameInput: HTMLInputElement | null = null;

	constructor(
		app: App,
		private readonly plugin: MoneySnapshots,
		private readonly kind: Kind,
		/** New: the snapshot to copy the lines from. Edit: the snapshot itself. */
		private readonly from: Snapshot | null,
		private readonly edit = false,
		private readonly onCreated?: (path: string) => void,
	) {
		super(app);
		const today = dateKey(new Date());
		if (edit && from) {
			this.name = from.name;
			this.at = from.at;
			this.status = from.status;
			this.partial = from.partial;
			this.autoName = false;
		} else {
			const month = today.slice(0, 7);
			// A new budget starts the month after the one it copies, when that is still ahead.
			this.at = kind === "budget" ? (from && from.at >= month ? nextMonth(from.at) : month) : today;
			this.status = kind === "budget" && this.at > month ? "projection" : "actual";
			this.name = atLabel(this.at, plugin.locale);
		}
	}

	onOpen(): void {
		this.modalEl.addClass("fm-modal");
		this.setTitle(this.edit ? "Edit snapshot" : this.kind === "budget" ? "New budget snapshot" : "New assets and debts snapshot");
		const { contentEl } = this;
		const budget = this.kind === "budget";
		new Setting(contentEl)
			.setName(budget ? "First month" : "Date")
			.setDesc(budget ? "The snapshot counts from this month until the next snapshot starts." : "The day these balances were read.")
			.addText((text) => {
				text.inputEl.type = budget ? "month" : "date";
				text.setValue(this.at).onChange((value) => {
					this.at = value.trim();
					if (this.autoName && (budget ? isMonth(this.at) : isDate(this.at))) {
						this.name = atLabel(this.at, this.plugin.locale);
						if (this.nameInput) this.nameInput.value = this.name;
					}
				});
				onEnter(text.inputEl, () => void this.submit());
			});
		new Setting(contentEl)
			.setName("Name")
			.setDesc("Say what makes this snapshot different, such as a new job or a second child.")
			.addText((text) => {
				this.nameInput = text.inputEl;
				text.setValue(this.name).onChange((value) => {
					this.name = cleanCell(value);
					this.autoName = false;
				});
				onEnter(text.inputEl, () => void this.submit());
				window.setTimeout(() => text.inputEl.select(), 0);
			});
		new Setting(contentEl)
			.setName("Status")
			.setDesc("A projection is what you expect; it counts until an actual snapshot takes its place. A scenario is a what-if: it never counts, and you put it next to the others.")
			.addDropdown((dropdown) =>
				dropdown
					.addOption("actual", "Actual")
					.addOption("projection", "Projection")
					.addOption("scenario", "Scenario")
					.setValue(this.status)
					.onChange((value) => (this.status = parseStatus(value))),
			);
		new Setting(contentEl)
			.setName("Incomplete")
			.setDesc(budget ? "It misses part of the month, such as the income. It then stays out of the chart per month." : "It misses positions, such as the home or a debt. It then feeds the trend per position, not your net worth over time.")
			.addToggle((toggle) => toggle.setValue(this.partial).onChange((value) => (this.partial = value)));
		if (!this.edit && this.from) {
			const from = this.from;
			new Setting(contentEl)
				.setName(`Start with the lines of ${from.name}`)
				.setDesc(`${from.lines.length} ${from.lines.length === 1 ? "line" : "lines"}. You then change only what differs.`)
				.addToggle((toggle) => toggle.setValue(this.copy).onChange((value) => (this.copy = value)));
		}
		new Setting(contentEl).addButton((button) =>
			button
				.setButtonText(this.edit ? "Save" : "Create")
				.setCta()
				.onClick(() => void this.submit()),
		);
	}

	private async submit(): Promise<void> {
		const budget = this.kind === "budget";
		if (!(budget ? isMonth(this.at) : isDate(this.at))) {
			new Notice(budget ? "Choose the first month." : "Choose the date.");
			return;
		}
		const name = this.name || atLabel(this.at, this.plugin.locale);
		if (this.edit && this.from) {
			if (await this.plugin.editMeta(this.from, { name, at: this.at, status: this.status, partial: this.partial })) this.close();
			return;
		}
		const path = await this.plugin.createSnapshot({ kind: this.kind, name, at: this.at, status: this.status, partial: this.partial, from: this.copy ? this.from : null });
		if (path === null) return;
		this.close();
		this.onCreated?.(path);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Add a line to a snapshot, or change one. */
export class LineModal extends Modal {
	private label: string;
	private category: string;
	private type: PositionType;
	private owner: string;
	private amount: string;
	private note: string;

	constructor(
		app: App,
		private readonly plugin: MoneySnapshots,
		private readonly snapshot: Snapshot,
		private readonly line: Line | null,
		preset: { category?: string; type?: PositionType } = {},
	) {
		super(app);
		this.label = line?.label ?? "";
		this.category = line?.category ?? preset.category ?? "";
		this.type = line?.type ?? preset.type ?? "asset";
		this.owner = line?.owner ?? "";
		this.amount = line ? storeAmount(line.cents) : "";
		this.note = line?.note ?? "";
	}

	onOpen(): void {
		this.modalEl.addClass("fm-modal");
		const kind = this.snapshot.kind;
		const word = KIND_INFO[kind].line.toLowerCase();
		this.setTitle(this.line ? `Edit ${word}` : `Add ${word}`);
		const { contentEl } = this;
		const submit = () => void this.submit();
		new Setting(contentEl).setName("Name").addText((text) => {
			text
				.setPlaceholder(kind === "budget" ? "Electricity" : "Savings account")
				.setValue(this.label)
				.onChange((value) => (this.label = cleanCell(value)));
			onEnter(text.inputEl, submit);
			if (!this.line) window.setTimeout(() => text.inputEl.focus(), 0);
		});
		if (kind === "balance")
			new Setting(contentEl).setName("Type").addDropdown((dropdown) =>
				dropdown
					.addOption("asset", "Asset")
					.addOption("debt", "Debt")
					.setValue(this.type)
					.onChange((value) => (this.type = value === "debt" ? "debt" : "asset")),
			);
		const known = kind === "budget" ? this.plugin.settings.categories.map((c) => c.name) : [];
		const used = this.plugin.snapshots(kind).flatMap((s) => s.lines.map((l) => l.category));
		const options = [...new Set([...known, ...used].filter(Boolean))];
		new Setting(contentEl)
			.setName(kind === "budget" ? "Category" : "Group")
			.setDesc(kind === "budget" ? "Pick one or type a new one; a new one counts as an expense until you give it a role in the settings." : "Such as savings, investments, pension, home or mortgage.")
			.addText((text) => {
				const list = contentEl.createEl("datalist", { attr: { id: "fm-category-options" } });
				for (const option of options) list.createEl("option", { attr: { value: option } });
				text.inputEl.setAttribute("list", "fm-category-options");
				text.setValue(this.category).onChange((value) => (this.category = cleanCell(value)));
				onEnter(text.inputEl, submit);
			});
		if (kind === "balance")
			new Setting(contentEl)
				.setName("Owner")
				.setDesc("Optional: whose it is.")
				.addText((text) => {
					text.setValue(this.owner).onChange((value) => (this.owner = cleanCell(value)));
					onEnter(text.inputEl, submit);
				});
		new Setting(contentEl)
			.setName(kind === "budget" ? "Amount per month" : "Balance")
			.setDesc(kind === "balance" ? "A debt as a positive amount." : "")
			.addText((text) => {
				text.inputEl.inputMode = "decimal";
				text
					.setPlaceholder("0.00")
					.setValue(this.amount)
					.onChange((value) => (this.amount = value));
				onEnter(text.inputEl, submit);
				if (this.line) window.setTimeout(() => text.inputEl.select(), 0);
			});
		new Setting(contentEl).setName("Note").addText((text) => {
			text.setValue(this.note).onChange((value) => (this.note = cleanCell(value)));
			onEnter(text.inputEl, submit);
		});
		new Setting(contentEl).addButton((button) =>
			button
				.setButtonText(this.line ? "Save" : "Add")
				.setCta()
				.onClick(submit),
		);
	}

	private saving = false;

	private async submit(): Promise<void> {
		if (this.saving) return;
		if (!this.label) {
			new Notice("Give it a name.");
			return;
		}
		const cents = parseAmount(this.amount || "0");
		if (cents === null) {
			new Notice("That amount is not a number.");
			return;
		}
		const key = this.line?.key ?? null;
		const values = { label: this.label, category: this.category, type: this.type, owner: this.owner, cents, note: this.note };
		this.saving = true;
		const saved = await this.plugin.editLines(this.snapshot.path, (lines) => {
			if (key === null) return [...lines, { ...values, key: newKey(this.label, lines), cells: [] }];
			if (!lines.some((l) => l.key === key)) throw new Error(`"${this.label}" is no longer in the note.`);
			return lines.map((l) => (l.key === key ? { ...l, ...values } : l));
		});
		this.saving = false;
		if (saved) this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
