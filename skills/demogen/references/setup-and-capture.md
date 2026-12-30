# Setup and capture

## Install the skill and the CLI

Run Vercel's Skills CLI from the project where you want to use Demogen. The skill uses the portable Agent Skills folder format. Follow the installer's agent selection, or use `--agent` with the ID for your host. For example, use `claude-code` for Claude Code, `codex` for Codex, `cursor` for Cursor, or `opencode` for OpenCode. The project skill location is selected by the installer for the host. See the [supported agents and their project paths](https://github.com/vercel-labs/skills/blob/main/docs/agents.md).

```sh
npx skills add fractalsynapse/demogen --skill demogen --project
npx skills list
```

For an explicit Claude Code installation, append `--agent claude-code` to the `add` command. Substitute your agent's ID to target another host. Check the installed skill using your host's discovery or invocation mechanism, then ask it to use `demogen` in a project session.

For a host with manual skill installation, copy the entire `skills/demogen/` directory to the host's documented skill search location. Keep `SKILL.md`, `references/`, and `examples/` together so relative links and assets resolve. Use the host's available shell and file tools for the recipes in this skill. A host without executable tools can still use the guides to develop a brief or scene YAML for you to run. See the [Agent Skills format](https://agentskills.io/specification) and [Vercel Skills CLI commands](https://github.com/vercel-labs/skills/blob/main/docs/commands.md#skills-add).

Use the version already pinned in the project when available. Follow the target application's package manager conventions for a project-scoped install. With npm, install the published CLI explicitly and invoke its local executable with `npx demogen`. For a CLI installation on PATH, run `npm install --global @fractalsynapse/demogen@0.1.8` and use `demogen` directly. The remaining examples use the executable name `demogen`.

```sh
npm install @fractalsynapse/demogen@0.1.8
npx demogen --version
npx demogen --help
```

Demogen 0.1.8 supports Node 22.22.1 and the project's Node 24.23.0 development baseline. Capture and video encoding use the Linux x86-64 Docker runtime. Managed Compose environments also need Docker Compose v2 or later. Pull the matching image with `demogen runtime install` and confirm its version with `demogen runtime inspect`. An existing `DEMOGEN_IMAGE` override should point to the intended matching image. Composition-only archive and JavaScript builds run with Node. Local generated narration needs the provider's separate setup. See [Demogen installation and quick start](https://github.com/fractalsynapse/demogen/blob/0.1.8/README.md) and [narration setup](narration-and-delivery.md).

## Set up the source project

Run from the project root or pass `--project /path/to/project`. If you need a fresh capture project, run `demogen project init`. For a composition-only project, a minimal `.demogen/project.yaml` contains `version: 1` and `name: Your project`. Use the existing configuration when extending a project.

| Location within `.demogen/` | Contents |
| --- | --- |
| `project.yaml`, `environments/`, `users/` | Project defaults, named environment profiles, authentication selectors and environment-variable references |
| `scenes/`, `themes/`, `voices/` | Versioned scene YAML, typography and colors, voice provider settings |
| `assets/`, `fixtures/` | Approved artwork, fonts, media, and synthetic workflow data |
| `.cache/`, `output/` | Local source captures, generated narration, and delivery files |

Asset paths in YAML are relative to `.demogen/`. A scene ID matches its filename stem. The installed CLI package ships editor schemas under `dist/*.schema.json`. Keep source scenes and approved assets under the host project's version-control conventions. Keep recordings and temporary data in their designated local or private locations.

For a capture, choose an environment that exposes the real app with safe test data. With `lifecycle: attach`, you supply the running service. For `managed`, use an isolated Compose project with dedicated volumes and available ports. Use host network mode for trusted loopback endpoints. On a named Docker network, set a browser-reachable application URL and host-reachable readiness URLs. Use a disposable sign-in profile with `valueFrom` variables for credentials and an authenticated target to confirm login. See [environment and user examples](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/guide.md#project-files).

## Record a sequence with a visible outcome

Define the first meaningful view, the action that matters, and the resulting UI state. Give each of those moments enough screen time for a new viewer to read it. Use realistic input and keep the pointer, popups, and important context in view. Use the actual browser controls when the action matters to the story.

This scene assumes a fixture playground with a Reports heading, a native Period selector, and a Monthly report ready message after selection. Adapt those strings and the route to the real application's observed UI. Save the scene as `.demogen/scenes/monthly-report.yaml`.

```yaml
version: 1
id: monthly-report
steps:
  - navigate: /reports
  - waitFor: {role: heading, name: Reports}
  - hold: 750ms
  - id: choose-period
    select: {role: combobox, name: Period, option: Monthly}
  - id: report-ready
    assert: {text: Monthly report ready}
  - hold: 2s
chapters:
  - {title: Choose a reporting period, start: choose-period}
```

Prefer role and accessible name, label, or test ID. Use CSS when necessary for native file inputs. Use explicit coordinates for deliberate pointer motion on a verified desktop layout. Use `frame` and `window` when focus moves to an embedded app or popup. For an attachment round trip, use `upload` with a fixture and `download` with `saveAs` and `expect` pointing at the expected fixture. Wait for stable UI with `waitFor`, verify state with `assert`, and reserve `hold` for time the audience needs.

```sh
demogen project doctor
demogen scene validate monthly-report
demogen scene capture monthly-report
demogen composition build monthly-report --format standalone
demogen composition inspect monthly-report
```

Use `demogen scene build monthly-report --format standalone` to capture and compile in one command. `scene run` performs actions without recording and can still modify application state. Keep each acceptance capture on a known revision with its assertions, source media, and action times. For a script or review, `--json` exposes machine-readable results.

## Reuse a good take

Keep the cached source media and its action markers. Edit layout, captions, highlights, or narration and run `composition build` to reuse the recording with the app offline. Capture again after changing steps, fixture bytes, machine input timing, identity, or environment. For a larger hybrid edit, retain the original capture, derive approved excerpts, and place them as video layers on a composition scene. See [composition and motion](composition-and-motion.md#cut-real-footage-into-the-drawing).

If an action fails, check readiness, uniqueness, focus, dialogs, and current UI state before changing the scene. Inspect raw footage for any private information before distributing it. Use clean source material because a trim or overlay leaves the original pixels in portable assets. See [action syntax and diagnostics](https://github.com/fractalsynapse/demogen/blob/0.1.8/docs/guide.md#scene-actions).
