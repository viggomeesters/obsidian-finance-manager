# With Bubble Vault

```text
money/
  20261214-budget-second-child/
    20261214-budget-second-child.md
```

In a vault with a [Bubble Vault](https://github.com/viggomeesters/obsidian-bubble-vault) profile (setting *Note layout*: Automatic), a new snapshot is an event package such as `money/20261214-budget-second-child/20261214-budget-second-child.md` in the folder you chose, usually the dossier it belongs to. It gets the event properties, a title, the Back and Finder buttons and the owner block, and counts as processed into that dossier because the dashboard already shows it. Choose *Plain notes* for one note per snapshot, such as `Finance/Budget/2027-02 Second child.md`.

The event name is the day you made the snapshot, the prefix from the settings (*Monthly budget: event name* and *Assets and debts: event name*) and the snapshot's name. The name of a snapshot is the note's title, not a `name` property. The plugin reads `.bubble-vault/profile.toml` for the vault's own choices: the label of the Back button, whether events get a Finder button, the classes and the name of the Activity section, which stays the last section of the note.
