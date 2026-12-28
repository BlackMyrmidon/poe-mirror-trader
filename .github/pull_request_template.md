## Summary

<!-- What changed and why. Link related issues with "Closes #123" when applicable. -->

## Testing

- [ ] `npm run ci` (format check, typecheck, unit tests, build, mocked browser E2E)
- [ ] `npm run test:e2e:electron` (desktop shell E2E, Windows)
- [ ] Manual check for the changed UI or desktop behaviour (describe below)

## Checklist

- [ ] Existing behaviour and features are preserved
- [ ] Tests or E2E assertions were added or updated where useful
- [ ] Docs / README updated if settings, hotkeys, workflows or user-facing behaviour changed
- [ ] No secrets, cookies, tokens, personal paths or `Client.txt` contents are included
- [ ] Version changes only appear in release pull requests (see `docs/RELEASING.md`)
