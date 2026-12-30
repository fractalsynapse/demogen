---
name: demogen
description: Plan, produce, and revise educational videos, product explainers, and browser walkthroughs with the Demogen CLI and .demogen YAML. Covers story and shots, real desktop evidence, continuous animated diagrams, voice and captions, web players, and narrated or silent video exports.
---

# Demogen

Build a film around what the viewer should understand, see, or be able to do. Use Demogen to put real application actions, original diagrams, titles, and narration on one editable timeline.

## Start with the requested outcome

1. Read the project's README, product decisions, workflow documentation, brand guide, and existing `.demogen/` scene files as relevant. Treat private context as research. Source public claims from approved references and observed behavior. Mark future or conditional behavior explicitly.
2. Identify the audience, their question, and the payoff. Plan the opening, evidence, and last image before choosing effects. Use a two-column script for picture and sound, and mark what each shot proves or explains. For a focused fix, diagnose the reported moment and preserve the approved story, footage, and voice around it.
3. Choose the source for each moment. Use a captured workflow for continuous interaction, a composition scene for a drawn explanation, or one composition with real browser excerpts and diagrams for both. Keep actions that prove a claim legible through their visible result. Preserve source captures and retain the action markers needed for the edit.
4. Make a short opening or handoff and watch it at normal speed before styling the full piece. Give the eye one clear subject, carry shared objects between shots, and vary the scale and pacing as the idea changes. Use original artwork and the project's real brand system. Set captions and voice against the same picture timeline.
5. Build, review, and deliver the requested formats. Validate the scene, confirm application outcomes, and review actual playback at full and small sizes. Watch the opening and transitions with sound and on mute. Identify remaining editorial decisions separately from technical verification.

## Load the references that match the task

| Task | Read |
| --- | --- |
| Install Demogen, initialize a project, record a workflow, or fix a capture | [Setup and capture](references/setup-and-capture.md) |
| Research the message, plan the story, choose visuals, or improve an edit that feels like slides | [Story and design](references/story-and-design.md) |
| Frame a recording, cut between footage and graphics, animate paths, or carry layers through chapters | [Composition and motion](references/composition-and-motion.md) |
| Choose a consistent voice, time captions, export, or review the actual media | [Narration and delivery](references/narration-and-delivery.md) |
| See how the opening, straight connector, drafting aesthetic, pacing, and voice evolved in practice | [Platfolio case study](references/platfolio-case-study.md) |

[Release handoff](examples/release-handoff.yaml) is a runnable composition scene with a question-led opening, coordinated diagram motion, a travelling version badge, and timed captions. Follow [its build instructions](references/composition-and-motion.md#build-the-release-handoff-example).

Check the installed version with `demogen --version` or `npx demogen --version`. The examples target 0.1.8. Consult the installed JSON schemas and version-matched documentation when working on another release. Use a matching runtime for capture and rendering. Install or update tooling within the user's requested environment.
