# Contributing

See [AGENTS.md](AGENTS.md) for setup, commands, conventions, and the quality gate.

1. Fork the repository and create a branch.
2. Make your changes and pass the quality gate.
3. Open a pull request against `main` explaining what changed and why.

Report bugs through [GitHub Issues](https://github.com/ernilambar/promptbench/issues).

## Releasing (maintainers)

1. Update `readme.txt`'s `== Changelog ==` section.
2. Bump `version` in `package.json`, then run `pnpm run version`.
3. Commit the version bump, then tag and push (matching the bumped version, e.g. `v1.0.1`):

```bash
git tag v1.0.1
git push origin v1.0.1
```

Pushing the tag triggers `.github/workflows/release.yml`, which builds the plugin and attaches the zip to a GitHub release.
