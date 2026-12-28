# Contributing to PoE Mirror Trader

Thanks for taking a look at PoE Mirror Trader. The project is maintained as a local-first desktop app, and contributions should keep it fast, private and dependency-light.

## Before you start

- Open an issue or start a discussion for larger features and behaviour changes so the approach can be agreed first.
- Small fixes (typos, documentation, focused bug fixes) can go straight to a pull request.
- Do not commit `Client.txt` contents, session cookies, account details, `POESESSID` values or other personal data. Screenshots should not contain account names or private information.

## Development workflow

1. Fork or branch from `master`, for example `feat/hotkey-recorder` or `fix/overlay-focus`.
2. Install dependencies with `npm ci`.
3. Make the change and keep existing behaviour intact unless the change is explicitly about that behaviour.
4. Run the checks locally:

   ```bash
   npm run format:check
   npm run typecheck
   npm test
   npm run build
   npm run test:e2e
   npm run test:e2e:electron
   ```

   `npm run ci` runs the format check, typecheck, unit tests, production build and mocked browser E2E in one go. The Electron suite requires the production build and Windows locally (it also runs on the Windows CI job).

5. If you changed formatting, run `npm run format` (Prettier).
6. Open a pull request against `master` and fill in the template. Both required CI checks must pass before a pull request can be merged.

## Guidelines

- Keep changes focused and avoid unrelated formatting or dependency churn.
- Add or update unit tests for pure logic (parsing, pricing, query building, hotkeys, validation) and E2E assertions for user-facing desktop or overlay behaviour.
- Update `README.md` or docs when you change settings, hotkeys, workflows or user-visible behaviour.
- Do not add telemetry, ads, auto-updaters, remote logging or any automation that breaks Grinding Gear Games' third-party policy.
- Only add dependencies when they are clearly needed and appropriately licensed.
- Release version bumps and tags are handled by maintainers; see [docs/RELEASING.md](docs/RELEASING.md).

By contributing, you agree that your contributions are licensed under the repository's MIT license.
