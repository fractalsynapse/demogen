# Release Demogen

The maintainer controls the [main merge and release](MAINTAINING.md#release-policy). A main merge deploys an image. Confirm the [qualification ledger](checklist.md) and [distribution review](distribution.md#dependency-inventory) before merging. Do not push a release tag until both the image and the npm publisher are ready.

## Workflow boundaries

| Workflow | Trigger | Result |
| --- | --- | --- |
| [Development](../.github/workflows/development.yml) | Push to a branch other than main, including staging, or a PR targeting staging or main | Check the CLI, package, desktop, native interactions, isolation and offline exports with read-only access. Manual runs also exercise ten repetitions and a five-minute recording. |
| [Production](../.github/workflows/production.yml) | Push to main | Verify and test the Linux image, push `ghcr.io/fractalsynapse/demogen:sha-<commit>` and update `latest` to that manifest if the commit is still the main tip. |
| [Release](../.github/workflows/release.yml) | Push a new numeric tag such as `0.1.1` | Require main history and matching versions. Verify the packed CLI against the commit image, promote its digest to the version tag, then publish the verified tarball to npm with provenance. |

The numeric tag has three decimal components. Leading zeros, prefixes, suffixes and build metadata are invalid. Both the host and the image use the numeric version. Use the version tag for clients. The moving `latest` image may contain unreleased changes.

## Register the first package

1. With npm 11.15 or newer and an authorized account, stage the tested tarball **once**, only for initial registration. Demogen used 0.1.0 for this step. Do not stage the release version. Check `npm stage list @fractalsynapse/demogen` and the public registry. [Staged publishing](https://docs.npmjs.com/staged-publishing/) creates a public `0.0.0-stage` placeholder and holds the candidate for review.
2. In GitHub, restrict the `npm` environment to deployment tags matching `[0-9]*.[0-9]*.[0-9]*`. The workflow independently enforces exact version syntax. Limit who can create release tags and change workflows.
3. Once the workflow exists and the first release is imminent, open [package settings](https://www.npmjs.com/package/@fractalsynapse/demogen/access). Add a GitHub Actions [trusted publisher](https://docs.npmjs.com/trusted-publishers/) with the values below. npm requires the first successful publish within two days of creating the connection. Recreate an expired connection.
4. **Use a free version for the first tag.** Demogen uses 0.1.1 so its release is independent of the staged 0.1.0. For optional cleanup of the registration upload, check the exact package, version, identity and checksum with `npm stage view <stage-id>`, then use `npm stage reject <stage-id>` with interactive authentication. A pending upload reserves that version. Approving it publishes the CLI outside Actions. Confirm the placeholder and publisher remain configured and the version is free. See the [npm stage reference](https://docs.npmjs.com/cli/v11/commands/npm-stage/).

| npm field | Value |
| --- | --- |
| Organization | `fractalsynapse` |
| Repository | `demogen` |
| Workflow filename | `release.yml` |
| Environment | `npm` |
| Permission | Publish |

Use the workflow filename alone. GitHub supplies its own token for GHCR. Only the npm publish job receives an OIDC identity. No npm secret is required.

## Publish a version

1. Prepare the changelog, update the versions in both application manifests, the core version constant and the Dockerfile label together. Run `pnpm verify`, then follow the issue and staging process. Review the exact source range, candidate checksums and evidence with the maintainer.
2. After the maintainer merges to main, wait for Production to succeed. Check the commit image digest in the job summary. Make sure the GHCR package is readable by the intended users. For public distribution confirm anonymous pulls work before publishing the CLI.
3. From a trusted checkout, fetch main and tags. Inspect the exact approved commit. The maintainer can then tag that commit, for example with `git tag -a 0.1.1 <approved-main-sha> -m "Demogen 0.1.1"` and `git push origin refs/tags/0.1.1`. Never move an existing release tag.
4. Verify the Release job summary digest matches Production. Check `npm view @fractalsynapse/demogen@0.1.1 dist.integrity` and the provenance on npm. Test a fresh installed package and its default image outside the workspace.

If the tag arrives early, wait for its Production image and retry the failed jobs for that same tag. A different existing release digest stops promotion. If the publish job fails, check the publisher, staging queue and public version first. Retry publishing only when the version is free and the checked artifact is available. A published version cannot be replaced.

The **Verify published npm package** job waits about six minutes for ordinary registry propagation. If that job fails after the publish job succeeds, rerun **Verify published npm package** by itself in GitHub Actions. It downloads the original verified tarball and checks the public version again. The release workflow requests 30-day retention for that artifact. If the artifact has expired, download the public tarball and compare its SHA-256 with the separately recorded release checksum.
