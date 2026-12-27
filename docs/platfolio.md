# Platfolio regeneration

Follow [Platfolio issue 752](https://github.com/fractalsynapse/platfolio/issues/752) and the acceptance section in that repository's maintenance guide. Work from an isolated Platfolio checkout prepared according to its project policy. Keep the original developer stack running.

1. Follow the [build instructions](../README.md) to prepare the CLI tarball and matching local image. Record both Git revisions, package SHA-256, Docker image ID and dependency versions.
2. Select the Node and pnpm versions pinned by Platfolio and install with a frozen lockfile. Set DEMOGEN_TARBALL to the absolute npm pack path and DEMOGEN_IMAGE to the matching local image.
3. Run `pnpm run demo:acceptance` in Platfolio. Use a new private DEMOGEN_OUTPUT for each repeat. Never upload the videos to public CI. Keep the report, test logs and review decision with the candidate.
4. Confirm the current catalog seed, native JavaScript selector, changelog, verification details and deployment link. Stop before deployment. Check the authenticated feedback frame, full idea text, chooser, submitted report, saved bytes and completed download. Confirm the underlying documentation page remains open.
5. Repeat with three fresh private environments. Verify owned Compose resources are gone. Compare offline playback to both encoded videos at normal speed. Review cursor, scrolling, dwell, dropdown highlight, typography, visual obstruction and exposed information. Record reviewer, candidate pair, date, decision and defects. A passing command leaves human review pending.

Staging and release remain separate. Follow each repository's required reviews, run integrated checks on staging and obtain release authorization before promotion or registry publication.
