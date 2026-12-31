# Releasing PoE Mirror Trader

PoE Mirror Trader uses GitHub Actions for pull-request validation and for building and publishing downloadable GitHub Releases. Releases are cut from version tags; the tag must match `package.json`.

## Workflows

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `.github/workflows/ci.yml` | Pull requests to `master`, pushes to `master`, manual runs, and called by the release workflow | Ubuntu: `format:check`, typecheck, 213 unit tests, production build, mocked browser E2E. Windows: production build and Electron shell E2E. |
| `.github/workflows/release.yml` | Tags matching `v*`, or manual run with an existing tag | Runs the full CI workflow, verifies the tag matches `package.json`, packages the Windows installer and portable exe with `electron-builder`, then creates or updates the GitHub Release with the generated notes and artifacts. |

A release is only published when both CI jobs pass. Pre-release tags such as `v1.0.0-rc.1` are published as GitHub pre-releases; plain tags such as `v1.0.0` are published as latest. Release artifacts are currently unsigned; Windows SmartScreen may warn on first launch.

### Release notes format

Keep release notes short. Use only two sections:

```markdown
## Download

- **Portable** (`PoE-Mirror-Trader-X.Y.Z-portable.exe`) - run directly, no installation.
- **Installer** (`PoE-Mirror-Trader-X.Y.Z-x64.exe`) - Start Menu and desktop shortcuts.

## What's new

- Short user-facing highlights.
```

Do not add extra sections (notes, links, comparison changelog, contributor lists) unless explicitly requested.

### Release retention

Keep only the **three newest published GitHub Releases** (latest + two previous). After a new release is published and verified, delete any older GitHub Releases, their assets and their tags. Apply the same rule to local `release/` artifacts: keep the newest three version sets and delete older installers/portables/blockmaps.

### Release assets

- `PoE-Mirror-Trader-<version>-x64.exe` — Windows installer (NSIS).
- `PoE-Mirror-Trader-<version>-portable.exe` — portable Windows executable.
- `PoE-Mirror-Trader-<version>-x64.exe.blockmap` — update blockmap produced by the installer.

## Cutting a release

Releases are prepared through a pull request so the version bump and any final fixes are validated by CI before the tag exists.

1. Make sure `master` is green.
2. Create a release branch, for example `release/1.0.0`.
3. Bump the version in `package.json` and `package-lock.json`:

   ```bash
   npm version 1.0.0 --no-git-tag-version
   ```

   Update docs or release-facing copy if needed, then open a pull request to `master`.
4. After the PR is merged, tag the merge commit and push the tag:

   ```bash
   git checkout master
   git pull --ff-only
   git tag -a v1.0.0 -m "PoE Mirror Trader 1.0.0"
   git push origin v1.0.0
   ```

   Pushing the tag starts the **Release** workflow.
5. Watch the run under **Actions → Release**. When it succeeds, the release appears under **Releases** with downloadable assets and auto-generated notes. Edit the release notes on GitHub if you want a hand-written summary.
6. Prune older releases so only the **three newest** remain (see Release retention above): delete any older GitHub Releases/assets/tags and older local `release/` artifact sets.

### Re-running or repairing a release

Open **Actions → Release → Run workflow** and enter an existing tag (for example `v1.0.0`). The workflow validates the same tag, rebuilds the Windows packages, and uploads the fresh assets to the existing release (or creates the release if it was never published).

The local equivalent of the packaging step is:

```bash
npm run package:win
```

Artifacts are written to `release/` (gitignored). Keep the running app closed before repackaging so Windows does not lock the executable.

## Required checks and branch protection

CI exposes these job names:

- `Typecheck, format, unit tests, build, mocked E2E`
- `Electron shell E2E`

If a job is renamed in `.github/workflows/ci.yml`, update the required-check list in `scripts/setup-branch-protection.mjs` and in any branch protection settings.

### Enabling PR-only merges

GitHub does not allow branch protection on private repositories without GitHub Pro. The protection API returns HTTP 403 while the repository is private on a free plan. Once the repository is public (or GitHub Pro is enabled), run:

```bash
npm run protect:main
```

This configures `master` to:

- require a pull request before merging (zero approving reviews required so a maintainer can self-merge, with stale reviews dismissed and conversations resolved);
- require the `Typecheck, format, unit tests, build, mocked E2E` and `Electron shell E2E` checks to pass on an up-to-date branch;
- block force pushes and deletions;
- apply the rule to administrators too, so nobody can push directly to `master`.

The script needs the GitHub CLI signed in with admin rights (`gh auth login`). To target a different repository or branch:

```bash
node scripts/setup-branch-protection.mjs owner/repo branch
```

### Public switch checklist

1. Review `LICENSE`, `NOTICE`, `README.md` and docs for anything private or unfinished.
2. Confirm there are no secrets, cookies, tokens, personal paths or local-only logs in the working tree or history.
3. Make the repository public in **Settings → General → Danger Zone**.
4. Run `npm run protect:main` to require PRs and both CI checks on `master`.
5. Optionally enable GitHub security features for the public repository (Dependabot alerts, private vulnerability reporting) and add labels/milestones for tracking release work.

After protection is enabled, land every change through a pull request and merge it only after both CI checks pass. Release tags can still be pushed by maintainers; they point at merged commits and are validated by the Release workflow.
