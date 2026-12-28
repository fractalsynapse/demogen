# @fractalsynapse/demogen

Generate silent browser demonstrations from YAML. Use Linux x86-64, Node 22.22.1 or later and Docker Engine. Each released CLI uses the matching version of `ghcr.io/fractalsynapse/demogen`. Set `DEMOGEN_IMAGE` to override the image for local testing.

Install the released package with `npm install --global @fractalsynapse/demogen`. Run `demogen runtime install` to pull its image. Run `demogen project init`, edit the environment and welcome scene, then run `demogen scene build welcome`. Inspect the result privately before sharing it.

See the [project guide](https://github.com/fractalsynapse/demogen#readme) for setup, runtime isolation, editing, playback and video export. Run `demogen --help` for the command inventory.
