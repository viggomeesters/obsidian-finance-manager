# Contributing

Thanks for helping. Open an issue first for anything larger than a small fix, so we can agree on the approach.

## Check

One command runs everything a change must pass: the manifest and version rules, the build, the tests and the official Obsidian lint.

```bash
npm ci
./scripts/check.sh
```

Enable the pre-push hook once per clone so the check runs before every push:

```bash
git config core.hooksPath .githooks
```

GitHub Actions is currently unavailable on this account, so the check runs on the maintainer's machine:

```bash
./scripts/ci-local.sh          # after pushing the branch
```

It clones the pushed commit into `~/.cache/obsidian-money-snapshots/ci/`, runs `./scripts/check.sh` there and reports the result as the commit status `ci/local`. It runs the commit's own code, so it only accepts the head of a branch in this repository: a contribution from a fork is read first and then pushed to a branch here.

## Data

Never commit your own finances. Tests, fixtures and screenshots use an invented household only.
