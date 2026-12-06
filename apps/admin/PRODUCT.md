# Product

<!-- impeccable:product-schema 1 -->

This record covers the Admin only. The Android learner app (Stage 5) gets its
own record. Domain terms follow `GLOSSARY.md` and section 4 of
`docs/product/poc-context.md`.

## Platform

web

## Users

One trusted admin, the developer, working on a desktop browser. They write and
publish Lessons for one invited learner: a Thai-speaking person preparing for
the Danish citizenship exam. Nobody else edits content and nobody else studies
with it for now.

The admin reads English and Thai and checks Thai Lesson Texts against the
English original. They cannot read the Danish Sources well enough to check a
Lesson against them.

## Product Purpose

The Admin is the browser tool for the whole content workflow, with no curl or
direct database access. The admin finds Lessons, drafts them by chapter, writes
Lesson Texts, cites Sources, uploads the narrated MP3, and publishes. Each
Published Lesson is what the learner hears and reads on their Android phone.

It is successful when the admin can take a chapter from Draft to Published, and
later fix or replace it, without losing edits and without leaving the learner
with a wrong or missing Lesson.

## Operating Context

- Lesson Texts are drafted outside the Admin. The English original comes from a
  checked fact list (ADR-0012, the `write-lesson-text` skill), then Thai is
  translated from it. The admin pastes the result in or uses **Load .md file**.
- Narration comes from ElevenLabs (web app or `pnpm narrate`). The admin copies
  the narration script with **Copy as plain text** and uploads the MP3 they get
  back. The MP3 goes straight from the browser to S3.
- Production runs on a private admin site reached over Tailscale (ADR-0007).
  The admin types `ADMIN_API_TOKEN` at runtime and it stays in memory only, so
  a refresh asks for it again.
- Admin controls are in English. Lesson Text editing covers `th`, `en` and
  `da`, with Thai selected first. No Danish Lesson Text is written for now.

## Capabilities and Constraints

- Lessons: catalogue filtered by chapter and status. Create a Draft, delete a
  Draft, publish with a version kind (content change or fix), replace a
  Published version in one step, create a new version from a Published or
  Archived Lesson. Archived Lessons are read-only.
- Lesson Texts: one Save per Language tab. Content is Markdown typed into a
  plain textarea. A read-only preview renders it with `packages/lesson-text`,
  the same renderer the learner app uses, so the preview shows what the learner
  sees.
- Sources: find, create and edit (URL, publication date), never delete. A
  Draft's Lesson Source page and section references are edited and saved
  separately.
- Audio: one upload at a time, with Uploading, Finalizing, Failed / Retry
  finalization and Complete states. Recovery is page-local. The current audio
  plays from a temporary Playback URL, and **Reload audio** renews it.
- Saving is explicit; there is no autosave and no "save everything". The Admin
  shows saved and unsaved state, keeps edits when a request fails, and asks
  before leaving with unsaved work. Every confirmation appears in the page; only
  tab close and refresh use the browser's warning.
- Desktop-first, basically responsive. Phone authoring is not a requirement.
- Out of scope: multiple admins or roles, rich-text or WYSIWYG editing, audio
  history and rollback, pagination and full-text search.

## Evidence on Hand

- `docs/product/poc-context.md`: domain, scope and the confirmed Stage 4, 4b and
  4c Admin requirements.
- `docs/adr/`: decisions, including ADR-0007 (private admin site), ADR-0011
  (Markdown content) and ADR-0012 (English original, then translation).
- `GLOSSARY.md`, which points to the ubiquitous language.
- No users, testimonials or metrics exist beyond the one admin and one learner.
  Do not invent any.

## Product Principles

- The learner comes first. An Admin feature earns its place by protecting what
  the learner hears and reads.
- Never lose the admin's work. Unsaved edits, upload recovery state and the
  form behind a failed request all survive errors.
- State is always visible: Draft, Published or Archived, saved or unsaved, and
  each upload step. No step is hidden behind a combined action.
- The preview is the learner's view. What the Admin renders is what the phone
  renders.
- It is a tool for one expert user. Efficiency and clarity beat onboarding,
  persuasion or portfolio polish.
