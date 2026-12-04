---
name: write-lesson-text
description: Draft a Lesson's English Lesson Text from a Source through a checked fact list, then translate it into Thai.
disable-model-invocation: true
argument-hint: "A Source's PDF path or URL and its pages, a .facts.md path, or a .en.md path"
---

# Write a Lesson Text

A Lesson's Lesson Texts are written in three invocations, each one step. Pick the step by the argument, and read only that step's file:

| Argument                                               | Step                       | Follow                       |
| ------------------------------------------------------ | -------------------------- | ---------------------------- |
| A Source's PDF path or URL, and its pages or sections  | 1a–1b: fact list and check | [facts.md](facts.md)         |
| `.local/lessons/<name>.facts.md`                       | 1c: English Lesson Text    | [english.md](english.md)     |
| `.local/lessons/<name>.en.md`                          | 2: Thai Lesson Text        | [translate.md](translate.md) |

Anything else: ask the admin which step they mean.

Why the steps are split this way: ADR-0012 (`docs/adr/0012-draft-lesson-texts-in-english-then-translate.md`).

## Files

- Every file this skill writes goes in `.local/lessons/`, which is git-ignored, because this repo is public. The one exception is a new row in the term list.
- `<name>` is a short kebab-case name for the Lesson's topic, such as `folketinget`, or the admin's if they give one. Later steps keep it.
- Before replacing a file that exists, ask the admin: it may hold their review.
- Lesson Texts are English (`.en.md`) and Thai (`.th.md`) only (ADR-0012).

## Lesson Text rules

Read these in `docs/product/poc-context.md` before writing a Lesson Text:

- Section 4, **Lesson Text**: the original, translations, own words, short quotes.
- **Stage 4c — Lesson Text formatting**: the supported Markdown, heading sizes, note markers and their labels, Load .md file.

## Term list

[terms.md](terms.md) holds each Danish exam term, meaning a Danish word the Source uses for something Danish the learner may meet on the exam: an institution, law, office, document, event or practice, or a value the material names, such as folkestyre. Each row has the English and Thai every Lesson Text uses for it.
