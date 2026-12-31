# Contributing to Promptbench

Thanks for your interest in contributing! Here is everything you need to get started.

## Development

### Setup

```bash
composer install
pnpm install
```

### Commands

- `pnpm build` — Build JS/CSS assets
- `pnpm format` — Format JS/CSS/JSON with Prettier
- `composer lint` — Lint PHP (parallel-lint + PHPCS)
- `composer format` — Auto-fix PHP with PHP Code Beautifier

### Quality Gate

Before submitting changes, both must pass with zero errors:

```bash
composer lint
pnpm build
```

## Code Style

- **PHP**: Tab indentation. Follows WordPress Coding Standards + `NilambarCodingStandard` + Slevomat rules. Use short array syntax `[]`. All `use` statements must be imported (no fully-qualified names in code), sorted alphabetically, no group use, no leading backslash. Text domain is `promptbench` — wrap all translatable strings in `__()`, `_e()`, etc.
- **JS/CSS/JSON**: Formatted by Prettier using the unmodified `@wordpress/prettier-config` (configured via the `prettier` field in `package.json`).
- **Autoloading**: PSR-4, `Nilambar\Promptbench\` maps to `app/`.
- **PHP minimum**: 8.0. Use typed properties, match expressions, named arguments, constructor promotion where appropriate.

## Changelog Management

Changelog entries live in `readme.txt` (`== Changelog ==`, config `.flatlogrc.json`) and are managed with:

```bash
npx --yes @nilambar/flatlog@3.1.0 <command> --file readme.txt
```

Available commands: `validate`, `bullet "<Prefix: text>"`, `release <version>`, `get-release-notes <version>`.

## Contributing

1. Fork the repository and create a feature branch.
2. Run `composer install && pnpm install` to set up the environment.
3. Make your changes. Run `pnpm build` and `composer lint` — both must pass with zero errors.
4. Open a pull request against `main` with a clear description of what and why.

Bug reports are welcome via [GitHub Issues](https://github.com/ernilambar/promptbench/issues).

## Releasing (maintainers)

1. Update `readme.txt`'s `== Changelog ==` section.
2. Bump `version` in `package.json`, then run `pnpm run version`.
3. Commit the version bump, then tag and push (matching the bumped version, e.g. `v1.0.1`):

```bash
git tag v1.0.1
git push origin v1.0.1
```

Pushing the tag triggers `.github/workflows/release.yml`, which builds the plugin and attaches the zip to a GitHub release.
