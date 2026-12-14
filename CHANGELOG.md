# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-14

### Added

- A cockpit with two tabs, *Monthly budget* and *Assets and debts*, each with a dashboard and a snapshots screen (#1).
- Snapshots as plain notes: a `finance` property, a month or date, a status (actual or projection) and a table of lines. A budget snapshot counts until the next one starts.
- Dashboard: key figures with the change since the previous snapshot, a chart per month or over time, snapshots side by side with drill-down per category, and what changed from one snapshot to the next.
- Snapshots screen: edit amounts in place, add, change and remove lines, rename a snapshot, and start a new one as a copy.
- Totals as properties of each snapshot note, for Bases and search.
- Bubble Vault: in a vault with a profile a new snapshot is an event package with the event properties, navigation and owner block.
- Settings: folders, note layout, currency and your own budget categories with their role.
