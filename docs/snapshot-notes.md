# Snapshot notes

A snapshot is one note. This is a budget snapshot, with five of its lines (the totals in the properties are those of the whole household):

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

## The table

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

## How the sums work

- **Income**: lines in a category with the role *income*.
- **Fixed costs**: lines in a category with the role *expense*, and in any category the settings do not name.
- **Savings**: what you set aside before living.
- **Free for living**: income minus fixed costs and savings.
- **Left after living budget**: free for living minus the lines with the role *living*, your budget for daily spending.
- **Net worth**: assets minus debts.

When two budget snapshots start in the same month, the actual one counts over the projection.

## What a write changes

When you change something in the cockpit, the plugin rewrites the rows you changed and the totals in the properties. Rows and cells you did not touch keep their text, including rows without a name (a subtotal of your own) and an amount written as `1.250,00`. A column the plugin needs and the note lacks, such as `Key`, is added at the end, and a snapshot note without a table gets one. Editing a snapshot's name, month or date and status changes its title (or its `name` property) and those properties. Everything else in the note stays as it is.

## What is listed as a problem

A snapshot shows at its top what could not be read: a note without a table of lines, a line without a readable amount (it counts as 0), two lines with the same key, a type that is neither asset nor debt (it counts as an asset), and a `period` or `date` that is no month or date.
