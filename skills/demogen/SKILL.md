---
name: demogen
description: Plan, produce, and revise educational videos, product explainers, and browser walkthroughs with the Demogen CLI and .demogen YAML. Helps choose a visual approach, plan story and shots, combine browser evidence with other media, author voice and captions, and export web players or videos.
---

# Demogen

Build a film around what the viewer should understand, see, or be able to do. Demogen can put real application actions, illustration, other media, titles, and narration on one editable timeline. Use the project's preferred workflow and the tools provided by the current agent host.

## Start with the requested outcome

1. Read the project's README, product decisions, workflow documentation, brand guide, and existing `.demogen/` scene files as relevant. Treat private context as research. Source public claims from approved references and observed behavior. Mark future or conditional behavior explicitly.
2. Identify the audience and what they should take away. Choose a treatment that fits the subject, the available evidence, and the viewing context. Plan the opening, evidence, and last image before choosing effects. Use a two-column script for picture and sound, and mark what each shot proves or explains. For a focused fix, diagnose the reported moment and preserve the approved story, footage, and voice around it.
3. Choose the source for each moment. Use a captured workflow for continuous interaction, a composition scene for an edit built from media and graphics, or a hybrid composition that mixes real browser excerpts with other material. Keep actions that prove a claim legible through their visible result. Preserve source captures and retain the action markers needed for the edit.
4. For a new or uncertain direction, test it on a short representative sequence. Watch for what a viewer notices and understands. Choose cuts, hold times, and any continuing visual motifs based on that review. Use approved artwork and honor the project's brand guidance where applicable. When using voice and captions, align them with the picture.
5. Build, review, and deliver the requested formats. Validate the scene, confirm application outcomes, and review actual playback at full and small sizes. Watch the opening and transitions with sound and on mute. Identify remaining editorial decisions separately from technical verification.

## Load the references that match the task

| Task | Read |
| --- | --- |
| Install Demogen, initialize a project, record a workflow, or fix a capture | [Setup and capture](references/setup-and-capture.md) |
| Research the message, plan the story, or compare visual approaches | [Story and design](references/story-and-design.md) |
| Frame a recording, cut between footage and graphics, animate paths, or carry layers through chapters | [Composition and motion](references/composition-and-motion.md) |
| Choose a consistent voice, time captions, export, or review the actual media | [Narration and delivery](references/narration-and-delivery.md) |
| See how one project’s visual and editorial choices evolved through feedback | [Platfolio case study](references/platfolio-case-study.md) |

[Release handoff](examples/release-handoff.yaml) is an optional exercise in coordinated diagram motion. Follow [its build instructions](references/composition-and-motion.md#build-the-release-handoff-example) to try the technique with an example scene.

Check the installed version with `demogen --version` or `npx demogen --version`. The examples target 0.1.8. Consult the installed JSON schemas and version-matched documentation when working on another release. Use a matching runtime for capture and rendering. Install or update tooling within the user's requested environment.
