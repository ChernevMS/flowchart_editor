# Contributing

Branch from the current development base. Edit the sources in src and locales, then run `npm run build` and commit the generated editor.html. Keep changes to the project format compatible with legacy files. Add a synthetic regression fixture for fixes affecting storage, geometry or routing.

Run `npm ci`, `npm run check` and `npm run test:browser` after installing the Playwright browsers. Native changes also need the platform checks in [the release guide](docs/RELEASE.md). Use a temporary profile for all tests. Remove actual project files, settings, backups, local paths and signing credentials before sharing a change.
