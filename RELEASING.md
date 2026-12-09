# Releasing @skewtape/plugin-skewtape

A release is a tag. npm trusts this repository's `publish.yml` workflow by trusted publishing, the pattern of skewtape's own SDKs, so no token is stored anywhere. The package is published under the `skewtape` scope: `@skewtape/plugin-skewtape`.

## One time, on npm

Trusted publishing is set on the package's page, which npm shows once the package exists. A new configuration must publish within 2 days.

| Field | Value |
|---|---|
| Package | `@skewtape/plugin-skewtape` |
| Organization or user | `skewtape` |
| Repository | `plugin-skewtape` |
| Workflow filename | `publish.yml` |
| Environment name | `npm` |
| Allowed action | `npm publish` |

If npmjs.com offers no trusted publishing settings before a first publish, the first version goes out once by hand, from a checkout at the tag, logged in to npm as a member of the `skewtape` scope. Then set the form above, and every later version is a tag.

```bash
bun install --frozen-lockfile
```

```bash
bun run build
```

```bash
npm publish --access public
```

(A scoped package is private to npm unless `--access public` says otherwise; `publishConfig` in `package.json` says it too.)

The `skewtape` scope exists on the registry; who owns it can only be seen when logged in. GitHub creates the `npm` environment on its first use. Protection rules on it (a required reviewer, tags only) are optional.

## A release

1. Set `version` in `package.json` and merge it by pull request.
2. Tag the merge commit and push the tag:

```bash
git tag -a v0.2.0 -m "@skewtape/plugin-skewtape 0.2.0"
```

```bash
git push origin v0.2.0
```

3. The workflow runs on the tag.
   - The `build` job has no token in reach. It checks that the tag is the version in `package.json`, installs from the lockfile, builds, runs the tests and the type check, and packs. It then checks that the tarball names this repository (`repository.url` must equal `git+https://github.com/skewtape/plugin-skewtape.git`, case-sensitive, or npm refuses the provenance with E422) and this package, and loads the tarball in a clean project.
   - The `publish` job runs in the `npm` environment and is the only one allowed to ask GitHub for an OIDC token. It publishes that tarball with npm 11.21.1 on Node 24, runs none of the package's scripts, and adds provenance once the repository is public.

If the push of a tag started no run, start one on that tag:

```bash
gh workflow run publish.yml --ref v0.2.0
```

A run on a branch stops at the version check. npm never takes a version twice: a wrong release is fixed by the next version.

## What a release depends on

- `skewtape >=0.1.13 <0.2.0`: every action's call, the live feed, the quote and the backtest, as well as the download that checks a sha256 and the check of a folder against its `CHECKSUMS.sha256`, come from skewtape's own SDK. Raise the upper bound only after the tests pass on the new minor.
- `@elizaos/core >=2.0.5 <3`, a peer: the feed service extends its `Service` class, so the plugin imports it when it loads.
- The sample date and its sha256 are pinned in `src/sample.ts`. Samples are not kept for ever: when the pinned date is gone, a new release pins the newest one.
