#!/usr/bin/env bash
#
# release.sh — preflight checks, merge feature branch to main, push.
# CI handles tagging and publishing automatically after push.
#
# Usage:
#   npm run release
#
# Run this from your feature branch when you're ready to ship.
#
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

die()  { echo -e "${RED}ERROR: $*${NC}" >&2; exit 1; }
info() { echo -e "${GREEN}$*${NC}"; }
warn() { echo -e "${YELLOW}$*${NC}"; }

# --- preflight ---------------------------------------------------------------

BRANCH=$(git rev-parse --abbrev-ref HEAD)

# Must NOT be on main (you release FROM a feature branch)
[ "$BRANCH" != "main" ] || die "Must be on a feature branch, not main.\n  The release script merges your feature branch into main."

# Clean working tree
if ! git diff --quiet || ! git diff --cached --quiet; then
  die "Working tree is dirty. Commit or stash changes first."
fi

# --- read version ------------------------------------------------------------

VERSION=$(node -p "require('./package.json').version")
[ -n "$VERSION" ] || die "Could not read version from package.json"
TAG="v${VERSION}"

info "Branch:  $BRANCH"
info "Version: $VERSION"
info "Tag:     $TAG"
echo ""

# --- check version is new ----------------------------------------------------

info "=== Checking version ==="
node tools/checkVersion.cjs || die "Version check failed. Bump the version before releasing."
echo ""

# --- stamp release notes ------------------------------------------------------

NOTES=docs/release-notes.md
if grep -q "(unreleased)" "$NOTES"; then
  info "Stamping release notes: removing '(unreleased)' from $TAG"
  # portable sed -i (macOS needs '' arg, Linux does not)
  if [[ "$OSTYPE" == darwin* ]]; then
    sed -i '' "s/## v${VERSION} (unreleased)/## v${VERSION}/" "$NOTES"
  else
    sed -i "s/## v${VERSION} (unreleased)/## v${VERSION}/" "$NOTES"
  fi
fi

# --- run quality gates -------------------------------------------------------

# CodeQL on the whole tree, as CI scans main after the merge. The PR scan
# on GitHub only looks at changed lines and missed two findings in v1.3.4.
info "=== Running CodeQL locally (npm run codeql) ==="
npm run codeql || die "CodeQL found new issues. Fix them, or after review add them to .github/codeql/accepted-findings.json."

info "=== Running build (core + standalone offline editor) ==="
npm run build:all || die "Build failed. Fix errors before releasing."
echo ""

info "=== Verifying release artifacts (standalone + npm pack) ==="
npm run verify:release || die "Release verification failed."
echo ""

if [ "${SKIP_PLAYWRIGHT:-}" != "1" ]; then
  info "=== Standalone editor smoke (Playwright) ==="
  npx playwright install chromium 2>/dev/null || true
  npm run test:standalone:e2e || die "Standalone Playwright smoke failed."
  echo ""
else
  warn "=== Skipping Playwright standalone smoke (SKIP_PLAYWRIGHT=1) ==="
  echo ""
fi

info "=== Building air-gapped zip ==="
node tools/buildAirgapZip.cjs || die "Air-gap zip build failed."
echo ""

info "=== Running tests ==="
npm test || die "Tests failed. Fix failures before releasing."
echo ""

if [ "${SKIP_PLAYWRIGHT:-}" != "1" ]; then
  info "=== Full coverage (Jest + Playwright Istanbul) ==="
  npm run build:coverage || die "Instrumented build failed."
  npm run test:e2e:coverage || die "E2E coverage tests failed."
  npm run coverage:merge || warn "Coverage merge failed (non-blocking)."
  echo ""
else
  warn "=== Skipping Playwright e2e coverage (SKIP_PLAYWRIGHT=1) ==="
  echo ""
fi

info "=== Verifying publish workflow will succeed ==="
# Simulate what publish.yml's release job does: gzip + check all release assets exist.
gzip -9 -k -f dist/quikdown_edit_standalone.esm.min.js dist/quikdown_edit_standalone.umd.min.js \
  || die "gzip standalone bundles failed."

RELEASE_ASSETS=(
  dist/quikdown.umd.min.js
  dist/quikdown.esm.min.js
  dist/quikdown.cjs
  dist/quikdown_bd.umd.min.js
  dist/quikdown_bd.esm.min.js
  dist/quikdown_edit.umd.min.js
  dist/quikdown_edit_standalone.esm.min.js
  dist/quikdown_edit_standalone.umd.min.js
  dist/quikdown_edit_standalone.esm.min.js.gz
  dist/quikdown_edit_standalone.umd.min.js.gz
  "dist/quikdown-airgap-${TAG}.zip"
  dist/quikdown.light.min.css
  dist/quikdown.dark.min.css
  dist/THIRD_PARTY_LICENSES.txt
  dist/quikdown.d.ts
  dist/quikdown_bd.d.ts
  dist/quikdown_edit.d.ts
  dist/quikdown_ast.d.ts
  dist/quikdown_json.d.ts
  dist/quikdown_yaml.d.ts
  dist/quikdown_ast_html.d.ts
)
MISSING=0
for asset in "${RELEASE_ASSETS[@]}"; do
  if [ ! -f "$asset" ]; then
    warn "  MISSING release asset: $asset"
    MISSING=$((MISSING + 1))
  fi
done
[ "$MISSING" -eq 0 ] || die "$MISSING release asset(s) missing. publish.yml would fail."
info "  All ${#RELEASE_ASSETS[@]} release assets verified."
echo ""

# --- capture any badge/docs/dist drift and commit it before releasing -------
# `npm test` and `npm run build` regenerate README.md badges, dist files, and
# the root index.html (from buildDocs). If anything changed, commit it to the
# feature branch so the squash-merge includes it.

if ! git diff --quiet || ! git diff --cached --quiet; then
  warn "Build/test produced uncommitted changes (badges, docs, dist)."
  warn "Committing them to '$BRANCH' before squash-merging."
  git add -A
  git commit -m "chore: refresh badges, dist, and docs for ${TAG}" || die "Auto-commit of drift failed."
  echo ""
fi

# --- show summary ------------------------------------------------------------

COMMIT_COUNT=$(git rev-list --count main..HEAD 2>/dev/null || echo "?")
info "=== Preflight passed ==="
info "  Branch:  $BRANCH"
info "  Version: $VERSION ($TAG)"
info "  Commits: $COMMIT_COUNT since main"
echo ""

warn "This will:"
warn "  1. Push $BRANCH to origin"
warn "  2. Create a PR to main"
warn "  3. Auto-merge after CI passes (squash)"
warn "  4. CI will auto-tag $TAG and publish to npm"
echo ""

read -r -p "Proceed? [y/N] " CONFIRM
[[ "$CONFIRM" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 0; }

# --- push branch and create PR -----------------------------------------------

info "\nPushing $BRANCH to origin..."
git push -u origin "$BRANCH" || die "Push failed."

info "\nCreating PR..."
PR_URL=$(gh pr create \
  --title "release ${TAG}" \
  --body "Automated release from \`${BRANCH}\`.

## Changes
$(git log --oneline main..HEAD | sed 's/^/- /')" \
  2>&1) || die "PR creation failed: $PR_URL"

info "PR created: $PR_URL"

info "\nEnabling auto-merge (squash)..."
gh pr merge --squash --auto || warn "Auto-merge not available — merge manually after CI passes."

info "\n=== Release $TAG submitted ==="
info "CI will run on the PR. After merge, CI will:"
info "  1. Create tag $TAG"
info "  2. Publish to npm with provenance"
info "  3. Create GitHub Release"
echo ""
info "Monitor at:"
echo "  $PR_URL"
echo "  https://github.com/deftio/quikdown/actions"
