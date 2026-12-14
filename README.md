# Finance Manager

A finance cockpit for Obsidian. Two things come back in every household: what the month costs, and what you own and owe. Finance Manager keeps both as named snapshots in plain Markdown notes and shows how they change.

![The budget dashboard in a dark theme: key figures for this month and a chart of fixed costs per month by category, with projected months drawn lighter](docs/images/budget-dashboard.png)

> Version 0.1.0, not released yet. Tested on desktop (Linux). All figures in the screenshots are invented.

## What it does

- **Two tabs.** *Monthly budget* for income, fixed costs, savings and what is left for living. *Assets and debts* for savings, investments, your home, a mortgage, a loan.
- **Snapshots, not bookkeeping.** A snapshot is the whole picture at one moment. You make one when something changes: a new job, a move, a child. There are no transactions and no bank import.
- **A budget counts until the next one.** A snapshot for December is also January's, until a snapshot for February starts.
- **Projections.** Mark a snapshot as a projection to plan ahead. The dashboard draws it lighter, and an actual snapshot for the same month takes its place.
- **Start from a copy.** A new snapshot begins with the lines of an earlier one, so you change only what differs.
- **Dashboard.** Key figures with the change since the previous snapshot, a chart per month, snapshots side by side with a drill-down per category, and a list of what changed.
- **Edit in place.** Type an amount in the snapshot and press Enter; only that line of the note changes.
- **Your notes.** One note per snapshot, with the lines as an ordinary table. Readable and editable without this plugin.
- **Private.** No network access, no telemetry. Your figures never leave your vault.

![Snapshots side by side with the Children category opened, and the list of what changed between snapshots](docs/images/side-by-side.png)

<table>
<tr>
<td><img src="docs/images/budget-snapshot.png" alt="A budget snapshot: its lines per category with an amount field each, and the change since the previous snapshot"></td>
<td><img src="docs/images/balance-dashboard.png" alt="The assets and debts dashboard: net worth, assets and debts with a line chart over time"></td>
</tr>
</table>

Finance Manager is a record-keeping tool. It gives no financial advice.

## Use

Click the wallet in the ribbon, or run **Finance Manager: Open cockpit**. Pick a tab, then **New snapshot**: choose the first month (or the date, for assets and debts), give it a name and add lines.

A snapshot note looks like this:

```markdown
---
finance: budget
period: 2027-02
status: projection
income: 5840
expenses: 2575.83
savings: 500
free: 2764.17
---

# Second child

| Line | Category | Amount | Note | Key |
| --- | --- | ---: | --- | --- |
| Salary Robin | Income | 3350.00 |  | salary-robin |
| Mortgage | Housing | 1240.00 |  | mortgage |
| Daycare | Children | 310.00 | two days, after allowance | daycare |
| Index fund | Savings | 250.00 |  | index-fund |
| Groceries and fun | Living | 1500.00 |  | groceries-and-fun |
```

| Property | Meaning |
| --- | --- |
| `finance` | `budget` or `balance`. A note with this property is a snapshot, wherever it lives. |
| `period` | Budget: the first month it counts for, as `YYYY-MM`. |
| `date` | Assets and debts: the day the balances were read, as `YYYY-MM-DD`. |
| `status` | `actual` (the default) or `projection`. |
| `name` | Optional. Without it the name is the note's first heading, else the file name. |
| `income`, `expenses`, `savings`, `free` | Written by the plugin from the table, for Bases and search. For assets and debts: `assets`, `debts`, `net_worth`. |

### The table

The first table with an amount column holds the lines. You can edit it by hand.

| Column | Meaning |
| --- | --- |
| `Line` or `Position` | The name you see. |
| `Category` | Budget: which category it belongs to. Its role (income, expense, savings, living) comes from the settings. |
| `Type`, `Group`, `Owner` | Assets and debts: `asset` or `debt`, a group such as *Savings* or *Home*, and whose it is. A debt is a positive amount. |
| `Amount` | Per month for a budget, the balance for assets and debts. Stored as `1911.97`; `1.911,97` and `€ 1,911.97` are read too. |
| `Note` | Free text. |
| `Key` | Keeps a line the same line across snapshots, so its trend survives a new name. Made for you; leave it as it is. |

Columns of your own are kept. A line without a readable amount counts as 0 and is listed at the top of the snapshot.

### How the sums work

- **Income**: lines in a category with the role *income*.
- **Fixed costs**: lines in a category with the role *expense*, and in any category the settings do not name.
- **Savings**: what you set aside before living.
- **Free for living**: income minus fixed costs and savings.
- **Left after living budget**: free for living minus the lines with the role *living*, your budget for daily spending.
- **Net worth**: assets minus debts.

When two budget snapshots start in the same month, the actual one counts over the projection.

## Bubble Vault

In a vault with a [Bubble Vault](https://github.com/viggomeesters/obsidian-bubble-vault) profile (setting *Note layout*: Automatic), a new snapshot is an event package such as `money/20261214-budget-second-child/20261214-budget-second-child.md` in the folder you chose, usually the dossier it belongs to. It gets the event properties, a title, the Back and Finder buttons and the owner block, and counts as processed into that dossier because the dashboard already shows it. Choose *Plain notes* for one note per snapshot, such as `Finance/Budget/2027-02 Second child.md`.

## Settings

| Setting | Default |
| --- | --- |
| Monthly budget: folder | `Finance/Budget` |
| Assets and debts: folder | `Finance/Balance` |
| Note layout | Automatic |
| Event names | `budget`, `balance` |
| Currency | `EUR` |
| Budget categories | Income, Benefits, Housing, Utilities, Transport, Health, Children, Subscriptions, Debts, Savings, Living |

Budget categories are yours to rename, in any language: one per line as `Name = role`. Their order is the order and colour on the dashboard.

## Privacy and access

Finance Manager reads the notes with a `finance` property and writes snapshot notes in the folders you chose, through Obsidian's own file API. In a vault with Bubble Vault it also reads `.bubble-vault/profile.toml`. It makes no network requests, collects nothing and has no telemetry.

## Install

Not in the community catalog yet. To try it, build it (see below) and copy `main.js`, `manifest.json` and `styles.css` to `.obsidian/plugins/finance-manager/` in your vault.

## Develop

```bash
npm ci
./scripts/check.sh
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [RELEASING.md](RELEASING.md).

## License

[MIT](LICENSE)
