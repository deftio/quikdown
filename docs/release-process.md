# Release Process

## Overview

Releases are automated. When a commit lands on `main` with a new version in `package.json`, CI publishes to npm, creates the git tag, and creates a GitHub Release. You bump the version, get it onto main, and CI does the rest.

There are two ways to release:

- **`npm run release`** — guided script that runs preflight checks, then (after you confirm) pushes your feature branch, opens a PR to main and enables squash auto-merge. Suited to solo maintainers.
- **Manual PR workflow** — push the branch, create a PR via `gh pr create`, wait for CI, merge via `gh pr merge`. Better for teams or when you want a review step.

Both end the same way: a push to main triggers CI, which handles publishing and tagging.

## Option A: `npm run release`

From your feature branch with everything committed:

```bash
npm run release
```

The script (`tools/release.sh`) will:
1. Verify you're on a feature branch (not main)
2. Check for a clean working tree
3. Check that the version is not already on npm or tagged (`tools/checkVersion.cjs`)
4. Stamp the release notes: `## vX.Y.Z (unreleased)` in `docs/release-notes.md` becomes `## vX.Y.Z`
5. Run **CodeQL** on the whole tree (`npm run codeql`, see below); any finding not in `.github/codeql/accepted-findings.json` stops the release
6. Run **`build:all`** (core + **standalone offline editor**)
7. Run **`verify:release`** (npm pack + standalone size/import checks)
8. Run **`test:standalone:e2e`** (Playwright smoke on the bundled editor)
9. Build **`quikdown-airgap-vX.Y.Z.zip`**
10. Run unit tests (`npm test`)
11. Run the full coverage pass (`build:coverage`, `test:e2e:coverage`, `coverage:merge`)
12. Gzip the standalone bundles and check that every GitHub Release asset exists
13. Auto-commit any badge/dist drift (including standalone bundles) to the feature branch
14. Ask for confirmation, then push the branch, open a PR to main, and enable squash auto-merge (`gh pr merge --squash --auto`)

`npm run release:no-playwright` (`SKIP_PLAYWRIGHT=1`) skips steps 8 and 11.

### CodeQL before pushing

The CodeQL check on a pull request only reports findings on the lines the PR changes. The full scan runs on `main` after the merge, so a finding can first appear after a release has shipped (this happened with v1.3.4). `npm run codeql` (`tools/codeqlLocal.cjs`) runs the full scan locally with the same config and query suites as `.github/workflows/codeql.yml`.

- Needs the CodeQL CLI on `PATH`, or `CODEQL=/path/to/codeql`. CI pins its CodeQL bundle in `.github/workflows/codeql.yml` (`tools:`), and the script stops if the local CLI is a different version, so both run the same queries. It prints a note when a newer CodeQL exists; to upgrade, change the pin and install the same version locally, then run `npm run codeql`.
- Output goes to `tmp/codeql/` (git-ignored).
- Findings that were reviewed and dismissed on GitHub are listed in `.github/codeql/accepted-findings.json`, matched by rule, file and source line. A new finding fails the run: fix it, or, after review, add it there and dismiss the alert on GitHub with the same reason.

**Normal dev / pre-commit does not build standalone.** Husky runs `lint` + `npm test` only. The ~60s standalone Rollup step runs here, in CI (`ci.yml` dry-runs the release steps, `publish.yml` builds the published files), and when you explicitly run `build:standalone`.

CI takes over once the PR merges.

## Option B: Manual PR workflow

### 1. Create a feature branch

```bash
git checkout main
git pull
git checkout -b feature/your-change-name
```

### 2. Bump the version, then make changes

Bump first, on the new branch, before any other change. Builds, badges, site pages and CI checks all read the version, so work done on the old number collides with the published release.

```bash
npm version patch --no-git-tag-version   # or minor / major
npm run updateVersion

# Day-to-day dev (no standalone build)
npm run build
npm test

# Before release (or let `npm run release` do it)
npm run build:all
npm run verify:release
npm run test:standalone:e2e
```

### 3. Commit

```bash
git add -A
git commit -m "v1.2.5: description of changes"
```

The pre-commit hook runs `npm run lint` and `npm test` automatically. If either fails, the commit is blocked — fix the issue and try again.

### 4. Push and create a PR

```bash
git push -u origin feature/your-change-name

gh pr create \
  --title "v1.2.5: short description" \
  --body "- change 1
- change 2
- change 3"
```

### 5. Wait for CI, then merge

CI runs the `build` job (build, test, package and type checks, and a dry run of the release steps). Branch protection requires this to pass.

```bash
# Check CI status
gh pr checks

# Merge when green
gh pr merge --squash
```

### 6. CI handles the rest

After merge to main, CI automatically:
1. Runs the **`build`** job again on the push to main
2. If the tag `vX.Y.Z` does not exist yet, triggers **`publish.yml`** with that tag and the merge commit
3. **Publish job** runs `npm ci`, **`build:all`**, `npm publish --provenance`, then creates and pushes the tag
4. **Release job** rebuilds (the build writes the `.gz` files with `pages/downloads.json`), builds the air-gap zip, and creates the **GitHub Release** with the core and standalone `.min.js` bundles, the `.gz` files, **`quikdown-airgap-vX.Y.Z.zip`**, the `.d.ts` type definitions, the MCP module, and the CSS themes

### 7. Verify

```bash
# Check the release appeared
gh release list --limit 3

# Check npm
npm view quikdown version
```

## If something goes wrong

### Publish job failed

The publish job creates the tag only after `npm publish` succeeds, so a failed publish leaves no tag. Rerun it against the merge commit:

```bash
gh workflow run publish.yml -f tag=v1.2.5 -f sha=<merge-commit-sha>
```

If npm publish and tagging succeeded but the release job failed, rerun only the failed job (`gh run rerun <run-id> --failed`); running the whole workflow again would try to publish the same version to npm.

### Pre-commit hook is too slow

The hook runs full lint + tests. This is intentional — it prevents broken commits. If you need to bypass it temporarily (not recommended):

```bash
git commit --no-verify -m "wip: temporary"
```

### Version already exists on npm

`npm run release` runs `tools/checkVersion.cjs`, which stops if the version is already on npm or tagged. Bump to the next version and try again.

## What CI does (detail)

| When | What runs |
|------|-----------|
| **PR / push to main (ci.yml `build`)** | `npm run build`, `npm test`, dist + `.d.ts` file checks, `verify:package`, `verify:types`, then a release dry run: `build:all`, air-gap zip, gzip, release-asset check. No Playwright |
| **Push to main (ci.yml `trigger-publish`)** | If tag `vX.Y.Z` is new, runs `publish.yml` |
| **Pre-commit (husky)** | `lint`, `npm test` — **no standalone, no build** |
| **`npm run release` (local)** | Version check, CodeQL (whole tree), `build:all`, `verify:release`, `test:standalone:e2e`, air-gap zip, `npm test`, e2e coverage, release-asset check |
| **publish.yml** | `build:all`, npm publish, tag, then GitHub Release assets (bundles + `.d.ts` + MCP + CSS + air-gap zip). It does not run tests or `verify:release`; those gates run before merge |

### Verification scripts

| Script | What it checks | When it runs |
|--------|---------------|-------------|
| `npm run verify:package` | All `exports.types` paths exist, npm pack dry-run | Every PR (ci.yml) |
| `npm run verify:release` | `verify:package` + standalone bundle size/imports + npm pack | `release.sh` |
| `npm run verify:types` | Installs the `npm pack` tarball into a temp project; type-checks ESM and CommonJS consumers (bundler, preserve, nodenext) and loads every entry point via `import` and `require` | Every PR (ci.yml) |

### Standalone (offline) editor

The **`quikdown_edit_standalone`** bundle (~10.2 MB minified / ~2.9 MB gzipped) ships on every release for air-gapped deployments. It is **not** part of the normal debug cycle.

| Check | Command |
|-------|---------|
| Build | `npm run build:standalone` or `npm run build:all` (both end with `buildSite`, which writes the `.gz` files and `pages/downloads.json`) |
| Verify (size, self-contained, npm pack) | `npm run verify:release` |
| Browser smoke | `npm run test:standalone:e2e` |
| Air-gap zip | `npm run build:airgap` |
| Docs | `docs/standalone-editor.md` |

## Branch protection

- `main` requires the `build` status check to pass before merge
- Direct pushes to `main` are discouraged — use PRs
- `v*` tags are created by `publish.yml`, not manually
