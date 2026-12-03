# Danish Citizenship Learning App — PoC Context

> Canonical domain and architecture context for Codex.
>
> **Phase:** Proof of Concept
> **Backend:** one Hono + TypeScript application (ADR-0009)
> **ORM:** Drizzle ORM + Drizzle Kit
> **Database:** PostgreSQL
> **Deployment:** Docker Compose on Hetzner CX23
> **Media:** AWS S3
> **PoC TTS:** MP3 generated in the ElevenLabs web app or by a local script, uploaded through the Admin

---

## 1. Product purpose

The application helps a Thai-speaking learner prepare for the Danish citizenship exam.

The primary learner uses an Android phone and is comfortable with it, but not with desktop-style software, and prefers listening while working. Product priorities are therefore:

- simple mobile UX,
- Thai explanations,
- audio-first lessons,
- background playback,
- Danish study content,
- and later Danish quiz questions with Danish, English, and Thai answer/explanation support.

The project is also a portfolio project demonstrating TypeScript backend development, mobile development, relational modeling, object storage, Docker/IaaS deployment, cloud integration, and CI/CD.

The real user's usability has priority over adding technologies only for portfolio value.

---

## 2. PoC success path

```text
Create Lesson
    ↓
Create localized Lesson Text
    ↓
Associate one or more reusable Sources
    ↓
Generate Thai MP3 manually in ElevenLabs web app
    ↓
Select MP3 in admin web
    ↓
Request temporary upload authorization from the Backend
    ↓
Browser uploads MP3 directly to object storage
    ↓
Backend validates the stored object
    ↓
Backend persists Media Asset metadata through its data module (Drizzle)
    ↓
Lesson Audio associates Lesson + Language + Media Asset
    ↓
React Native requests Lesson
    ↓
Backend returns Lesson data + temporary playback URL
    ↓
React Native streams/downloads directly from object storage
```

The PoC is complete when this vertical slice works reliably in the deployed environment.

---

## 3. Explicitly out of scope

Do not add these unless they become necessary for the PoC vertical slice:

- ElevenLabs API generation in the Backend (a local script that writes an MP3
  file for the admin to upload as usual is allowed),
- a separate ElevenLabs microservice,
- payments/subscriptions,
- full learner account management,
- server-synchronized progress,
- quiz-attempt history,
- recommendation systems,
- RabbitMQ or another broker,
- Kubernetes,
- separate deployed web and mobile backend services,
- video transcoding,
- active multi-cloud storage replication.

---

# 4. Ubiquitous language

Use these terms consistently in code, database names, APIs, issues, specs, and documentation.

## Lesson

A language-independent unit of citizenship-study content.

Contains structural data such as chapter, version, status, and timestamps.

A Lesson is not translated text and is not an audio file.

A chapter may have many Lessons but at most one Published Lesson. A Lesson's
**version** is given when it is published and is written `major.patch`, for
example 2.1. A chapter's first publication is 1.0. After that, the admin names
the kind of change, counted from the chapter's highest Published or Archived
version: a **content change** raises major and resets patch (2.1 → 3.0), and a
**fix** raises patch (2.1 → 2.2). The kind is the admin's judgement and is not
checked. A Draft has no version yet. The version is for the admin; the learner
is shown when a Lesson was last updated instead.

A **new version** is a Draft Lesson of the same chapter, created from a
Published or Archived Lesson by copying its Lesson Texts, Lesson Sources, and
current Lesson Audio.

A **replacement** archives a chapter's Published version and publishes another
version of the chapter in one step, so the chapter is never left without a
Published version.

## Lesson Text

A localized textual representation of a Lesson in one Language.

Identity:

```text
(lesson_id, language_code)
```

Contains:

```text
title
content
```

A Lesson's **original** is its English Lesson Text. Its other Lesson Texts are
**translations** of it; where they disagree, the English Lesson Text is right. A
translation adds nothing: an explanation the learner needs is a note in the
English Lesson Text, translated with the rest.

A Lesson Text explains its Sources in its own words and cites them through its
Lesson Sources; it does not reproduce their text. A short quote, where the exact
wording matters, is set as a quote and cited.

The **title** is plain text. The **content** is the lesson body the learner
reads, written in Markdown. Content the learner cannot be shown as formatting
is shown as plain text, never as raw markup or HTML.

The **narration script** is the content's plain-text form: the text the learner
sees, in reading order, without struck-through text. It is what is narrated into
the Lesson Audio in that Language. There is no separate narration text.

## Language

A supported language lookup value.

Initial values:

```text
da → Danish
en → English
th → Thai
```

## Source

A canonical external study source, for example an official PDF or government webpage.

A Source may support multiple Lessons.

A Source is the external document itself, not its address. Its canonical URL
is a trimmed, absolute HTTP(S) URL and must be unique by exact stored value.
Correcting the URL or publication date corrects the citation in every Lesson
that cites the Source, including Published and Archived Lessons: Lesson
immutability covers which Sources a Lesson cites and its page and section
references, not the Source's own details. Recognizing two textually different
URLs as the same Source remains an admin responsibility.

Do not duplicate the same canonical Source row for each Lesson.

## Lesson Source

The association between a Lesson and a Source.

It resolves:

```text
Lesson M:N Source
```

It stores relationship-specific reference information such as page ranges.

## Media Asset

Metadata identifying one binary object in object storage.

The actual MP3 bytes are not stored in PostgreSQL.

Stable identity uses:

```text
storage_provider
storage_container
object_key
```

Temporary presigned URLs are not Media Asset identity.

## Lesson Audio

A versioned audio rendition associated with:

```text
Lesson + Language + Media Asset
```

A `PUBLISHED` Lesson may receive its first Lesson Audio or promote a new audio
version without creating a new Lesson version. This does not permit changes to
the Lesson's structure, Lesson Texts, or Lesson Source associations. An
`ARCHIVED` Lesson cannot receive or promote Lesson Audio. Completing the same
Media Asset more than once returns the existing Lesson Audio rather than
creating another version.

## Upload Intent

Short-lived authorization that lets the admin browser upload one specific object directly to object storage.

For the PoC it accepts one `.mp3` file declared as `audio/mpeg`, from 1 byte
through 50 MiB, whose bytes match the SHA-256 the admin browser declared, and
expires after 15 minutes.

## Playback URL

Short-lived, read-only access to one Media Asset.

It is generated at runtime, expires after one hour, and is never persisted.

## Backend

The one Hono application that serves the Admin API and the Mobile API, owns
relational persistence, and holds the AWS identity. It is the only application
with direct PostgreSQL access (ADR-0009).

_Avoid_: BFF, Data Service. These were the names before ADR-0009; ADRs and
historical stage records keep them.

## Data module

The Backend's in-process API to PostgreSQL, exported by the data package
(`packages/data`). It is the only code that uses Drizzle or connects to
PostgreSQL. Its operations return results or named outcome codes, never HTTP
responses; the Backend's routes map those to Problem Details.

## Admin API

The Backend's `/api/admin/*` routes. From Stage 6 they are served only on its
unpublished admin listener (ADR-0007).

## Mobile API

The Backend's public `/api/mobile/*` routes for the learner's app.

---

# 5. Current PoC relationships

```text
Lesson   1 ───── 0..* Lesson Text
Language 1 ───── 0..* Lesson Text

Lesson 1 ─────── 0..* Lesson Source
Source 1 ─────── 0..* Lesson Source

Therefore:
Lesson M:N Source

Lesson   1 ───── 0..* Lesson Audio
Language 1 ───── 0..* Lesson Audio

Media Asset 1 ── 0..* Lesson Audio   (shared across new versions, ADR-0008)
```

```mermaid
erDiagram
    LESSON ||--o{ LESSON_TEXT : has
    LANGUAGE ||--o{ LESSON_TEXT : "written in"

    LESSON ||--o{ LESSON_SOURCE : cites
    SOURCE ||--o{ LESSON_SOURCE : "used by"

    LESSON ||--o{ LESSON_AUDIO : has
    LANGUAGE ||--o{ LESSON_AUDIO : "dubbed in"
    MEDIA_ASSET ||--o{ LESSON_AUDIO : backs
```

---

# 6. PoC EER

The visual EER intentionally excludes FK columns for readability.

**Drizzle must still define all required foreign keys and constraints.**

Current entities:

1. `lesson`
2. `lesson_text`
3. `language`
4. `source`
5. `lesson_source`
6. `media_asset`
7. `lesson_audio`

Surrogate `id` columns use PostgreSQL generated identity integers. The PoC has
one database writer and does not require distributed or offline ID generation.

## `lesson`

```text
lesson
- id [PK]
- chapter
- version [nullable]
- version_patch [nullable]
- status
- created_at
- updated_at
```

Constraints:

```text
chapter > 0
version >= 1, version_patch >= 0
version and version_patch absent exactly when status = 'DRAFT'
UNIQUE(chapter, version, version_patch)
```

`version` is the major part and `version_patch` the patch part of a
`major.patch` version. Stage 4b adds `version_patch` (existing versions N
become N.0; Drafts lose theirs). APIs carry both as integers, and versions
compare major first, then patch.

Statuses:

```text
DRAFT
PUBLISHED
ARCHIVED
```

The PostgreSQL enum is named `lesson_status`.

Multiple Draft and Archived Lessons may exist for a chapter, but at most one
Lesson may be `PUBLISHED`. PostgreSQL enforces this with a partial unique index
on `chapter` where `status = 'PUBLISHED'`.

New Lessons always begin as `DRAFT`, with no version. Allowed lifecycle
transitions are:

```text
DRAFT -> PUBLISHED
PUBLISHED -> ARCHIVED
```

Publication gives the Lesson its version: 1.0 for the chapter's first
publication, and otherwise the chapter's highest Published or Archived version
raised by the admin's chosen kind of change (content change or fix). A replacement archives the
chapter's Published Lesson and publishes the new one in one transaction; it is
refused when the Draft's Lesson Texts and Lesson Source associations are
identical to the Published Lesson's. A Draft that is no longer wanted is
deleted with its Lesson Texts, Lesson Source associations, and Lesson Audio
instead of being archived. Lessons archived as Drafts before Stage 4b keep
their status and version.

`ARCHIVED` is terminal. Lesson structure, Lesson Texts, and Lesson Source
associations may be changed only while the Lesson is `DRAFT`. After it leaves
`DRAFT`, corrections require a new Lesson version rather than editing the
published or archived version in place. Lesson Audio is independently
versioned: a `PUBLISHED` Lesson may receive or replace its current audio, but an
`ARCHIVED` Lesson may not.

Both `created_at` and `updated_at` default to the database clock on insertion.
`updated_at` represents the last change to the complete Lesson aggregate. The
data module explicitly advances it when Lesson structure or status, a Lesson
Text, a Lesson Source association, or the current Lesson Audio changes; no
database trigger maintains it. Creating a `PENDING` Media Asset alone does not
advance the Lesson timestamp. Final draft edits and the transition to
`PUBLISHED` may be submitted as one command, and the data module applies them
atomically.

## `language`

```text
language
- code [PK]
- name
```

Initial rows:

```text
da | Danish
en | English
th | Thai
```

`code` stores a BCP 47-compatible Language code up to 35 characters. The
Language table controls which codes the application supports; do not replace it
with a closed database enum.

## `lesson_text`

```text
lesson_text
- lesson_id [PPK]
- language_code [PPK]
- title
- content
```

Primary key:

```text
(lesson_id, language_code)
```

Implementation FKs:

```text
lesson_id → lesson.id
language_code → language.code
```

Functional dependency:

```text
(lesson_id, language_code) → title, content
```

`title` and `content` are required and must contain at least one non-whitespace
character.

## `source`

```text
source
- id [PK]
- url
- published_at [nullable]
```

Some Sources, particularly government webpages, have no reliable publication
date. Store `published_at` when it is known and use `NULL` otherwise.

`source` is canonical and reusable.

Do **not** put `lesson_id` in this table.

The relationship is owned by `lesson_source`.

Constraints:

```text
UNIQUE(url)
```

The Backend validates that `url` is an absolute HTTP(S) URL after trimming
surrounding whitespace.

Possible future fields, only when required:

```text
title
publisher
retrieved_at
```

## `lesson_source`

Current EER:

```text
lesson_source
- lesson_id [PPK]
- source_id [PPK]
- page_from
- page_to
- section_reference
```

Primary key:

```text
(lesson_id, source_id)
```

Implementation FKs:

```text
lesson_id → lesson.id
source_id → source.id
```

This resolves the M:N relationship.

Example:

```text
Source 1 = official citizenship-study PDF

Lesson 1 → Source 1 → pages 10–15
Lesson 2 → Source 1 → pages 16–22
Lesson 3 → Source 1 → pages 40–44
```

Relationship-specific page references belong on `lesson_source`, not `source`.

Constraints:

```text
page_from IS NULL OR page_from > 0
page_to   IS NULL OR page_to > 0

when both exist:
page_to >= page_from
```

`page_from`, `page_to`, and `section_reference` are nullable. All three may be
absent when the entire Source supports the Lesson.

## `media_asset`

```text
media_asset
- id [PK]
- storage_provider
- storage_container
- object_key
- original_filename
- content_type
- size_bytes
- duration_ms
- status
- created_at
- uploaded_at
```

`created_at`, `content_type`, and `size_bytes` are required when the Media Asset
is created. `uploaded_at` remains `NULL` while it is `PENDING` and is set only
after successful object validation. `duration_ms` is optional and remains
`NULL` in Stage 3 because the Backend does not inspect MP3 bytes or trust a
client-supplied duration.

Constraints require `size_bytes > 0`, `duration_ms > 0` when present, and a
non-blank `content_type`. The database does not restrict Media Assets to one
specific MIME type.

Recommended uniqueness:

```text
UNIQUE(storage_provider, storage_container, object_key)
```

Use `BIGINT` for `size_bytes`.

Suggested statuses:

```text
PENDING
READY
FAILED
DELETED
```

`FAILED` is terminal in Stage 3 and requires a new Upload Intent. Superseded
`READY` Media Assets and their Lesson Audio rows remain as immutable history.
Deleting a Draft (Stage 4b) marks each Media Asset that no remaining Lesson
Audio uses as `DELETED` and removes its object from storage.

The PostgreSQL enum is named `media_asset_status`; do not use the overloaded
name `status` for the enum type.

Never store:

```text
MP3 bytes
permanent cloud credentials
temporary presigned URLs
```

## `lesson_audio`

The visual EER omits FKs.

Conceptual fields:

```text
lesson_audio
- id [PK]
- audio_version
- is_current
- created_at
```

Implementation requires:

```text
lesson_id [FK]
language_code [FK]
media_asset_id [FK]
```

`(lesson_id, language_code)` references the corresponding composite key on
`lesson_text`. Audio therefore cannot exist in a Language until the localized
Lesson Text exists.

Canonical shape:

```text
lesson_audio
- id [PK]
- lesson_id [FK]
- language_code [FK]
- media_asset_id [FK]
- audio_version
- is_current
- created_at
```

Recommended constraints:

```text
UNIQUE(lesson_id, language_code, audio_version)
UNIQUE(lesson_id, language_code, media_asset_id)
CHECK(audio_version > 0)
```

A Media Asset may back Lesson Audio in several Lessons: a new version's copied
current audio shares the original Media Asset (ADR-0008).

Recommended PostgreSQL partial unique index:

```sql
CREATE UNIQUE INDEX ux_lesson_audio_current
ON lesson_audio (lesson_id, language_code)
WHERE is_current = TRUE;
```

This guarantees at most one current audio version per Lesson + Language.

---

# 7. Normalization

The intended PoC schema is at least 3NF under the current domain rules.

## 1NF

Attributes are atomic. No lists of translations, URLs, or object keys are stored in one relational column.

## 2NF

Composite-key tables depend on their whole key.

```text
(lesson_id, language_code)
    → lesson_text.title
    → lesson_text.content
```

```text
(lesson_id, source_id)
    → lesson_source.page_from
    → lesson_source.page_to
    → lesson_source.section_reference
```

## 3NF

Non-key attributes describe the entity identified by the key rather than another non-key attribute.

The `lesson_source` bridge avoids duplicating canonical Source rows and correctly represents Source reuse across Lessons.

---

# 8. Resolved decisions and flagged ambiguities

## 8.1 Source section references

`section_reference` is the canonical term for a heading, clause, or section
within a Source. Do not use `session_reference`.

## 8.2 Lesson Audio FK strategy

Lesson Audio uses a composite foreign key:

```text
(lesson_id, language_code)
    → lesson_text(lesson_id, language_code)
```

This guarantees that audio cannot exist for a Language unless the corresponding
localized Lesson Text exists.

## 8.3 Media Asset ↔ Lesson Audio during upload

A `PENDING` Media Asset may exist without a Lesson Audio. Lesson Audio is
created only after the stored object has been validated and the Media Asset is
`READY`. Completion creates exactly one Lesson Audio per Media Asset; new
versions may later share that Media Asset (ADR-0008).

## 8.4 Object-storage provider

The PoC uses AWS S3 in `eu-north-1`. Do not build Azure Blob Storage support or
dual-provider synchronization.

## 8.5 Audio for published Lessons

A `PUBLISHED` Lesson may receive its first Lesson Audio or atomically promote a
new current audio version. Lesson Audio has its own version history, so this
does not reopen the Lesson or create a new Lesson version. Promotion advances
the Lesson's `updated_at`; creating a `PENDING` Media Asset does not. An
`ARCHIVED` Lesson cannot receive or promote Lesson Audio.

## 8.6 Playback authorization

Mobile Lesson detail includes current Lesson Audio metadata and a freshly
generated Playback URL. Playback does not require a separate API request, and
the response uses `Cache-Control: no-store`. When no current `READY` rendition
exists, `audio` is `null`. The Backend generates playback authorization without an
additional S3 metadata request and returns its expiry with the URL.

## 8.7 Upload acceptance and validation

The PoC accepts filenames ending in `.mp3`, declared as `audio/mpeg`, with a
size from 1 byte through 50 MiB. After upload, the Backend reads S3 object
metadata, and the data module checks it for the expected content type and exact
declared size. Neither downloads or inspects MP3 bytes. The signed upload requires `If-None-Match: *`, and the bucket
policy enforces conditional writes so a generated object key can be written
only once. The signature also binds the declared exact `Content-Length` and
`Content-Type`, and the file's SHA-256 (`x-amz-checksum-sha256`), so S3 rejects
any other bytes with `400 BadDigest`. The browser tracer must prove those signed headers work before
Stage 3 is complete. Stage 3 left S3 bucket versioning off; ADR-0010 turns it
on with 30-day expiry of old versions.

## 8.8 Upload completion semantics

Completion is idempotent per Media Asset. Repeating completion returns its
original Lesson Audio and never creates another audio version or promotes the
original version again. The response reports its actual `isCurrent` value,
including `false` after another rendition supersedes it; Stage 4 must correct
the existing response contract that requires `true`. When distinct uploads for
the same Lesson and Language first complete, each receives the next audio
version atomically and the last successful first completion becomes current.

For the PoC, the authenticated admin resubmits `lessonId` and `languageCode` at
completion. The Backend revalidates them, and the first successful completion binds
the Media Asset. The Upload Intent target is not persisted separately; add
durable intent binding if multiple or untrusted admins make resubmission unsafe.

First completion requires a matching Lesson Text and a Lesson in `DRAFT` or
`PUBLISHED`. A missing target returns `404`; a missing Lesson Text or an
`ARCHIVED` Lesson returns `409`. These target failures leave the Media Asset
`PENDING` so the admin can correct and retry.
An idempotent retry for an already-`READY` Media Asset and its original target
returns the existing Lesson Audio even after archival, without mutating it.

The Backend inspects the stored object and passes its S3 metadata to one data
module operation, which decides in one PostgreSQL transaction. A content-type or
exact-size mismatch marks the Media Asset `FAILED` and returns
`invalid_uploaded_media`; the Backend then deletes the object (§8.10). A match
marks the Media Asset `READY`, allocates the next audio version, demotes the
previous current version, creates the new current Lesson Audio, and advances
the Lesson's `updated_at`. A transaction failure leaves the object and
`PENDING` row safe to retry.

Superseded `READY` objects and Lesson Audio rows remain as immutable history.
A `FAILED` Media Asset is terminal and requires a new Upload Intent. `DELETED`
behavior is outside Stage 3.

## 8.9 Storage verification

Automated tests use an injected fake storage implementation. One opt-in tracer
uses isolated `smoke/` objects in the existing S3 bucket and deletes the exact
objects it creates. The PoC does not add MinIO or a second bucket.

Required S3 configuration is validated at Backend startup, but readiness does not
make a network request to S3. Per-request storage failures and the live tracer
provide the operational signal.

## 8.10 Object keys and failed uploads

Final audio object keys use `audio/{random UUID}.mp3`; they contain no Lesson
ID, Language code, or original filename. Live-tracer keys use
`smoke/{random UUID}.mp3`.

A transient S3 error or missing object during completion leaves the Media Asset
`PENDING` and returns a retryable error. An exact-size or content-type mismatch
first marks the Media Asset `FAILED`, then attempts to delete the private object.
A deletion failure is logged and may leave an inert orphan, but invalid media
cannot become playable. Abandoned `PENDING` rows or objects are not cleaned up
automatically in the PoC; add cleanup when leakage becomes measurable.

## 8.11 S3 access boundary

The S3 bucket is private with public access blocked. Its CORS policy allows
`PUT` from the local Admin origin and, once known, the private admin site origin (ADR-0007);
it uses no wildcard origins or unnecessary methods and headers. Its bucket
policy requires `If-None-Match` for object writes.

The Backend obtains temporary STS credentials through AWS IAM Roles Anywhere. A
private CA dedicated to this workload issues the application certificate,
whose subject CN remains `aws-iam` for the PoC cutover. The role trust
policy is restricted by both the exact Trust Anchor ARN and that certificate
CN.

The official `aws_signing_helper` runs inside the Backend container through
`credential_process` in a shared AWS profile. The AWS SDK uses its normal
credential provider chain and refresh behavior; the application contains no
custom credential-refresh logic and receives no permanent IAM access key. The
role maximum, profile duration, and helper request use two-hour sessions.
Each presigned URL uses a fresh SDK signing client and verifies that credential
expiration covers its full 15-minute upload or one-hour playback lifetime.
Metadata and deletion operations retain the shared client's normal SDK refresh.
The Backend uses a glibc-compatible Node base image for the helper. The one-shot
`migrate` and integration-test containers run from the same image but receive
no AWS profile or identity mounts. The Backend image
pins an official helper release and verifies its published checksum during the
build. Backend startup rejects legacy `AWS_ACCESS_KEY_ID` or
`AWS_SECRET_ACCESS_KEY` configuration so it cannot silently bypass the shared
Roles Anywhere profile.

The infrastructure repository commits only the public CA certificate at
`ez-dk-citizen/terraform/certs/ca.crt`. The workload certificate and private
key and shared AWS profile are provisioned on the host and bind-mounted
read-only at stable paths only into the Backend. The workload private key has mode
`0600` and is readable by the non-root Backend process. No CA private key, workload
private key, or private-key-bearing P12/PFX bundle is committed, baked into an
image, or managed by Terraform.

The current operator workflow is `scripts/setup-aws-s3.sh`. It checks the
host-provisioned certificate subject and chain against the public CA
certificate, verifies private-key mode, prepares or validates the shared
`roles-anywhere` profile, then builds and inspects the production-like Backend
image before checking the read-only mounts and non-root key access. Its final
STS proof reports only the account and assumed-role ARN. `--preflight` runs the
same image and mount checks without exchanging identity, for validating a
replacement while the Roles Anywhere profile is disabled. Neither mode creates
or persists AWS credentials.

Because no repository-driven production deployment exists yet, the Roles
Anywhere cutover was verified with the production-like application container
running locally against the live S3 bucket. Verification requires the real signing
helper and mounted workload identity, rejection of static AWS access-key
variables, the opt-in live tracer, and identity evidence for the Roles Anywhere
role. Live IAM inspection found zero access keys on the legacy workload user.
After fresh keyless identity and live S3 proof, an explicitly approved Terraform
plan retired the user and its policy attachment. Live IAM inspection confirmed
their absence, and the same identity and S3 proof passed after retirement.
Terraform converged with no changes. Stage 4b ticket 09 repeats the identity
and live S3 proof on the merged Backend. The local acceptance container is
stopped after testing; VPS deployment remains a separate Stage 6 concern.
If Roles Anywhere fails, S3-dependent requests fail until the operator repairs
the certificate, helper, profile, or trust configuration and repeats the
identity and live S3 proof. Creating a legacy IAM-user key is not a planned
fallback.

Storage logs include the request ID, operation, Media Asset ID, and AWS error or
request code. They never include presigned URLs or credentials. Stage 3 adds no
custom metrics or dashboards.

---

# 9. Architecture

The deployed shape. The Caddy sites and the listener split arrive in Stage 6;
locally, the Admin calls the Backend directly.

```mermaid
flowchart LR
    Admin[Admin / Developer] --> Web[React + Vite Admin]
    Learner[Mobile Learner] --> Mobile[React Native + Expo]

    subgraph Backend[Hono Backend]
        Routes[Admin API + Mobile API routes] -->|in-process| DataModule[data module]
    end
    DataModule -->|Drizzle ORM| DB[(PostgreSQL)]

    Web -->|HTTPS / REST| AdminSite[Caddy admin site on private network]
    Mobile -->|HTTPS / REST| Caddy[Caddy public site]
    Caddy -->|/api/mobile/*| Backend
    AdminSite -->|Admin UI + /api/admin/*| Backend

    Routes -->|Presign / HEAD / DELETE| Storage[(AWS S3)]
    Web -->|Direct MP3 PUT| Storage
    Mobile -->|Direct stream / download| Storage

    Eleven[ElevenLabs Web App] -. manual MP3 generation .-> Admin
```

---

# 10. Service boundaries

## Backend

The one client-facing application (ADR-0009): one Hono app, one image, one
process, one container. Today it has one listener. Stage 6 step 0 splits it
into a public listener serving `/api/mobile/*` through the public Caddy site
and an admin listener serving `/api/admin/*`, never published to the host and
reached only through the private admin site (ADR-0007). The public listener
will not register admin routes. `ADMIN_API_TOKEN` bearer auth remains the admin
authorization; network location is never an auth input.

Responsibilities:

- `/api/admin/*` (Admin API),
- `/api/mobile/*` (Mobile API),
- auth boundary,
- request validation,
- response composition,
- mapping data module outcomes to Problem Details,
- object-storage SDK integration,
- upload-intent creation,
- temporary upload URL generation,
- temporary playback URL generation,
- stored-object inspection for completion.

The Backend's routes must not:

- import Drizzle or `pg`, or query PostgreSQL other than through the data module,
- proxy normal MP3 bytes through the VPS,
- expose cloud credentials.

## Data module

The API of the data package (`packages/data`), which the Backend calls
in-process. The data package is the only package that depends on `drizzle-orm`
and `pg`. Its package `exports` expose only the data module API and a test-only
`./testing` entry, neither of which hands out Drizzle, so pnpm's strict
`node_modules` keeps the Backend's routes from importing it.

Responsibilities:

- Drizzle schema and relations,
- database queries and transactions,
- relational CRUD,
- constraints,
- committed migrations and the `migrate` command,
- domain outcomes such as `lesson_not_found` or `source_url_conflict`.

Its operations return results or named outcome codes, never HTTP responses.
The Backend's routes map each outcome to a status and Problem Details code in
one place. The connection pool has a bounded connection timeout
(`DATABASE_TIMEOUT_MS`, default 2000); a connection failure or timeout answers
`503 database_unavailable`.

```text
Client
  ↓
Backend routes
  ↓ in-process call
Data module
  ↓ Drizzle
PostgreSQL
```

---

# 11. Object storage

Database identity remains provider-neutral:

```text
storage_provider
storage_container
object_key
```

PoC provider:

```text
AWS S3 (`eu-north-1`)
```

MP3 bytes should bypass the Backend.

## Upload flow

```text
1. Admin chooses MP3.
2. Admin web hashes the MP3 and sends its metadata and SHA-256 to the Backend.
3. Backend validates the admin request.
4. Backend generates an opaque `audio/{random UUID}.mp3` object key.
5. Backend creates a PENDING Media Asset through the data module.
6. Backend generates short-lived upload authorization binding the declared exact
   `Content-Length`, `Content-Type: audio/mpeg`, `If-None-Match: *`, and the
   file's SHA-256 as `x-amz-checksum-sha256`.
7. Browser PUTs directly to object storage.
8. Browser notifies the Backend of completion.
9. Backend reads the object's content length and content type from S3 object
   metadata and passes them to the data module.
10. The data module marks the Media Asset READY if they match the exact declared
    size and `audio/mpeg`; a mismatch marks it FAILED, and the Backend deletes
    the object.
11. In the same transaction, Lesson Audio association/version is created or updated.
```

Suggested route:

```http
POST /api/admin/media/upload-intents
```

Example request:

```json
{
  "lessonId": 12,
  "languageCode": "th",
  "originalFilename": "lesson-12-th-v2.mp3",
  "contentType": "audio/mpeg",
  "sizeBytes": 2450000,
  "checksumSha256": "LXEWQrcmsEQBYnyp+6wy9chTD7GQPMTbAiWHF5IaSIE="
}
```

The object key must be server-generated.

## Playback flow

```mermaid
sequenceDiagram
    participant Mobile as React Native
    participant Backend as Backend routes
    participant Data as Data module (in-process)
    participant DB as PostgreSQL
    participant Storage as Object Storage

    Mobile->>Backend: GET /api/mobile/lessons/:id
    Backend->>Data: get lesson + text + current audio metadata
    Data->>DB: Drizzle query
    DB-->>Data: relational data
    Data-->>Backend: object key + metadata
    Backend->>Storage: create temporary read authorization
    Storage-->>Backend: playback URL
    Backend-->>Mobile: lesson DTO + playback URL
    Mobile->>Storage: stream/download directly
```

Never persist the temporary playback URL.

---

# 12. PoC tech stack

| Concern           | PoC choice                       |
| ----------------- | -------------------------------- |
| Admin frontend    | React + Vite                     |
| Mobile            | React Native + Expo              |
| Backend           | Hono + TypeScript                |
| ORM               | Drizzle ORM (data module only)   |
| Migration tooling | Drizzle Kit                      |
| Database          | PostgreSQL                       |
| Object storage    | AWS S3                            |
| TTS for PoC       | ElevenLabs web app manually      |
| Future TTS        | ElevenLabs API                   |
| Runtime           | Node.js                          |
| Package manager   | pnpm                             |
| Hosting           | Hetzner CX23 VPS                 |
| Containers        | Docker + Docker Compose          |
| Reverse proxy     | Caddy                            |
| Admin hosting     | Caddy admin site on Tailscale (ADR-0007) |
| DNS               | Cloudflare                       |
| CI/CD             | GitHub Actions                   |
| Registry          | GHCR                             |
| VPS deployment    | SSH + Docker Compose             |

---

# 13. Repository shape

Infrastructure (Terraform, Caddy) lives in the sibling `cannyboiz-devops-hub`
repository. Do not reorganize the repository merely to match this outline.

```text
ez-dk-citizen/
├── apps/
│   ├── admin/          # React + Vite
│   ├── backend/        # Hono + TypeScript: Admin API, Mobile API, storage
│   └── mobile/         # React Native + Expo (Stage 5)
│
├── packages/
│   ├── api-contracts/  # shared request/response schemas
│   ├── data/           # data module: Drizzle schema, migrations, operations
│   └── lesson-text/    # Lesson Text Markdown: the supported set, parsed to a tree
│
├── docs/
│   ├── adr/
│   ├── agents/
│   └── product/        # this document
│
├── scripts/            # container test workflows and operator setup
├── docker-compose*.yml
├── .github/workflows/  # CI; Stage 6 adds deployment
├── GLOSSARY.md
└── AGENTS.md
```

---

# 14. Drizzle ownership and migrations

The data package (`packages/data`) owns the Drizzle schema. The Backend reaches
it only through the data module API.

The repository uses one root pnpm workspace declaring `apps/*` and
`packages/*`, one root lockfile, and root scripts for development, build,
schema generation, migration, and tests.

Layout:

```text
packages/data/
├── drizzle/                # committed migrations
├── src/
│   ├── data-module.ts      # the data module API (main export)
│   ├── db/
│   │   ├── schema.ts       # tables, constraints, relations
│   │   ├── database.ts     # connection pool
│   │   └── migrate.ts      # the `migrate` command
│   └── features/
│       ├── lessons/
│       ├── media-assets/
│       └── sources/
└── drizzle.config.ts
```

Rules:

- define FKs and constraints in Drizzle schema,
- generate SQL migrations with Drizzle Kit,
- commit migrations,
- review generated SQL before production,
- use committed migrations for production,
- do not use schema push as the normal production migration mechanism,
- use database constraints for invariants that must never be violated,
- insert the required `da`, `en`, and `th` Language rows in the committed initial migration.

Local Compose includes `postgres`, a one-shot `migrate` service, and
`backend`. PostgreSQL must be healthy before migration starts, and the Backend
starts only after migration completes successfully. `migrate` runs the data
package's `migrate` command from the Backend image with only `DATABASE_URL`.

Local application runtime is container-first, as recorded in
[`ADR-0003`](../adr/0003-container-first-local-application-runtime.md).
`pnpm dev` runs Docker Compose Watch in the foreground. Compose starts
PostgreSQL, applies committed migrations, and then starts the Backend, which
becomes healthy on `/ready`. It also starts the Admin development server.

The base Compose file retains compiled services for reproducible integration
workflows. Its automatic local override selects development targets that run
`tsx watch`. Compose Watch synchronizes only Backend and Admin source; the data
package, shared contracts, dependency manifests, lockfiles, and Dockerfiles
trigger image rebuilds. Host `node_modules` and `dist` directories are never
synchronized into containers.

Tests, typechecking, workspace builds, and Drizzle migration generation remain
host-run. Initial startup applies committed migrations through the one-shot
`migrate` service; after generating a migration, `pnpm db:migrate` rebuilds the
image and reruns that service. Integration tests use the base Compose file with
an isolated project, database, and deterministic cleanup rather than reusing
development state.

Compose receives `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD`, then
constructs the internal `DATABASE_URL`. Drizzle consumes only `DATABASE_URL`.
Local Compose supplies clearly labeled development-only defaults, so
`pnpm dev` works without an `.env` file. Placeholder values live in a tracked
`.env.example`, ignored `.env` files may override local defaults, and
application startup outside local Compose still requires explicit credentials.

Constraint tests run against real PostgreSQL after applying migrations to a
fresh database. They exercise invalid inserts and deletes rather than merely
inspecting generated SQL.

Define bidirectional Drizzle relationship metadata for all seven tables in
addition to the SQL foreign keys, and exercise relational queries in the same
PostgreSQL integration suite.

Development flow:

```text
pnpm dev
    ↓
Compose Watch starts PostgreSQL → migrations → Backend
    ↓
Edit Backend source
    ↓
Compose syncs source; tsx reloads the Backend
(data package edits rebuild the image)
```

Schema change flow:

```text
Change Drizzle schema on the host
    ↓
Generate migration
    ↓
Review SQL
    ↓
Apply migration with `pnpm db:migrate` (one-shot `migrate` container)
    ↓
Run tests
    ↓
Commit schema + migration
```

---

# 15. API boundaries

The Stage 3 media route names below are fixed by the Object Storage design.
Both APIs are served by the Backend; `packages/api-contracts` holds their
request and response schemas.

## Admin API

```text
GET    /api/admin/lessons
POST   /api/admin/lessons
GET    /api/admin/lessons/:id
PATCH  /api/admin/lessons/:id
DELETE /api/admin/lessons/:id
PUT    /api/admin/lessons/:id/texts/:languageCode
PUT    /api/admin/lessons/:id/sources/:sourceId
DELETE /api/admin/lessons/:id/sources/:sourceId
GET    /api/admin/lessons/:id/audio/:languageCode

GET    /api/admin/sources
POST   /api/admin/sources
PATCH  /api/admin/sources/:id

POST   /api/admin/media/upload-intents
POST   /api/admin/media/:mediaAssetId/complete
```

Upload Intent accepts `lessonId`, `languageCode`, `originalFilename`,
`contentType`, `sizeBytes`, and `checksumSha256` (base64 of the file's SHA-256).
It returns `mediaAssetId`, `uploadUrl`, required upload headers, and `expiresAt`.

Completion accepts `lessonId` and `languageCode`. Both the first successful
completion and idempotent retries return `200` with the `READY` Media Asset and
the Lesson Audio originally created for it, including its actual `isCurrent`
value. An idempotent response need not describe the currently active rendition.

## Mobile API

```text
GET /api/mobile/lessons
GET /api/mobile/lessons/:id
```

Mobile Lesson detail includes current Lesson Audio metadata and its temporary
Playback URL and expiry, or `null` audio when no current `READY` rendition
exists. It generates the URL without another S3 metadata request and responds
with `Cache-Control: no-store`.

The non-null `audio` object contains only `mediaAssetId`, `audioVersion`,
`contentType`, numeric `sizeBytes`, nullable `durationMs`, `playbackUrl`, and
`playbackExpiresAt`. It does not expose the provider, bucket, object key, or
original filename.

## Data module

There are no internal HTTP routes; the Backend's routes call the data module
in-process and map its outcomes to Problem Details (§10).

The completion operation owns the atomic Media Asset and Lesson Audio
transaction. Generic independent write operations for those records are not
part of Stage 3.

---

# 16. Deployment

The root `docker-compose.yml` is the compiled base used by integration
workflows: `postgres`, the one-shot `migrate`, and `backend`. The automatic
local override adds Compose Watch development behavior and the Admin
development server, and publishes the Backend on
`127.0.0.1:${BACKEND_PORT:-3001}` and PostgreSQL on
`127.0.0.1:${POSTGRES_PORT:-5432}`.
`docker-compose.roles-anywhere.yml` mounts the AWS identity into `backend` only.
The deployment phase will add a production Compose file that keeps PostgreSQL
private (see Stage 6 item 2).

A Hetzner VPS already exists but is manually managed and does not yet run a
repository-driven `ez-dk-citizen` deployment. Terraform for that VPS exists in
the infrastructure repository but has not been applied and is not authoritative
for the live server. Stage 6 must reconcile the manual server with that
configuration before deciding to import or replace anything; Terraform must
not be run blindly against it.

```text
Hetzner CX23
├── Caddy
│   ├── public site  → backend public listener (/api/mobile/*)
│   └── admin site   → React + Vite admin static build
│                      + backend admin listener (/api/admin/*), same origin,
│                      reachable only over Tailscale
├── backend          (holds the Roles Anywhere identity)
├── migrate          (one-shot, no AWS identity)
└── postgres

External
└── AWS S3 (`eu-north-1`)
```

Network path:

```text
Internet
   ↓
Caddy :443
   ↓
Backend ──── presign / HEAD / DELETE ──→ AWS S3
   ↓ private Docker network               ↑
PostgreSQL                                │ direct MP3 PUT / GET
                                          │
                           Admin browser / mobile app
```

Rules:

- only Caddy needs public HTTP/HTTPS, and only for the mobile API,
- the Admin UI and `/api/admin/*` are same-origin on one private admin site
  (ADR-0007); the Backend admin listener is never published to the host,
- no tailnet hostname or address appears in code, tests, or tracers; origins
  and URLs come only from configuration,
- the Admin build receives no secrets; `ADMIN_API_TOKEN` is entered at runtime,
- PostgreSQL is private and reached only by the Backend and `migrate`,
- object storage is external,
- ordinary MP3 traffic bypasses the VPS.

---

# 17. CI/CD

CI is live ahead of Stage 6: `.github/workflows/ci.yml` runs on every pull
request to `main` and every push to it. Its `checks` job runs lint, type-check,
the Docker-free tests, and build; its `containers` job runs `test:dev`,
`test:integration`, and `test:e2e`. It needs no secrets. `test:roles-anywhere`
and `test:live-s3` stay manual because they need the workload identity and
write to the real bucket. Stage 6 extends the workflow from "Build Docker
images" onward.

Reuse the existing Docker + SSH deployment model.

```text
Push / Merge
    ↓
GitHub Actions
    ↓
pnpm install
    ↓
Lint + type-check + tests
    ↓
Build Docker images
    ↓
Push SHA-tagged images to GHCR
    ↓
SSH to Hetzner
    ↓
docker compose pull
    ↓
Run Drizzle migrations
    ↓
docker compose up -d
    ↓
Health checks
```

Prefer immutable Git SHA tags instead of relying only on `latest`.

---

# 18. Security

Never commit:

```text
database passwords
AWS access keys
JWT secrets
ElevenLabs API key
production .env files
```

The ElevenLabs API key is a development-machine secret, used only by the local
narration script (section 20). It lives in the root `.env` with the other local
settings, restored from the secrets repo's `backend.dev.sops.env` by
`just export-secret`. Change it there with `sops edit`, because each restore
rewrites `.env`. The Backend never receives it: Compose passes the Backend a
fixed list of variables, not the whole `.env`.

Move the key to its own secret file, read only by the script, when either
becomes true:

- someone who needs the other development secrets, such as a collaborator or a
  CI job, should not spend ElevenLabs credit;
- the whole `.env` starts reaching something else, such as a Compose service
  with `env_file: .env` or a production configuration copied from the
  development file.

A production Backend env file never carries the key.

Upload authorization expires after 15 minutes and is write-only and scoped to
one generated object key.

Playback authorization expires after one hour and is read-only and scoped to
one object.

Frontend clients never receive cloud credentials.

The S3 bucket blocks public access. Browser upload CORS uses an explicit origin
allow-list and permits only the required method and headers. The Backend exchanges
its runtime-provisioned X.509 workload identity for temporary STS credentials
through IAM Roles Anywhere; no permanent IAM-user access key is deployed.

Only the running Backend receives the workload certificate, workload private
key, and Roles Anywhere profile; `postgres`, `migrate`, and the integration-test
containers receive none. Code execution in the Backend could copy the workload
key. ADR-0009 accepts that risk and bounds it: the role reaches only `audio/*`
and `smoke/*`, writes are conditional, deletes stay recoverable for 30 days once
bucket versioning is applied (ADR-0010), and Stage 6 adds an alert for identity
use from anywhere but the VPS. The private key is mounted at runtime with restrictive
filesystem permissions and never enters the image, Terraform state, or source
control. The dedicated CA private key remains external and is never deployed.

Routine workload-certificate rotation is a manual operator procedure scheduled
at least 30 days before the current certificate expires. Stage the replacement
certificate and key at alternate host paths, retain CN `aws-iam` and the
current Trust Anchor, Roles Anywhere profile, role, and trust-policy identity,
then run the full operator check before switching active files. Keep the current
identity available until the replacement passes.

If the workload private key is compromised, replacing only the mounted
certificate and key is insufficient because the old certificate remains valid.
The operator immediately disables the Roles Anywhere profile and issues a key
and certificate with a new CN. Update the canonical
`ez-dk-citizen/terraform/roles-anywhere.tf` trust policy's
`aws:PrincipalTag/x509Subject/CN` condition to that exact CN through a reviewed
Terraform plan while the profile is disabled. Run the operator `--preflight`
against the staged files with
`AWS_ROLES_ANYWHERE_EXPECTED_CERTIFICATE_CN` set to the new CN while the profile
is disabled, then independently inspect the live AWS role trust policy to
confirm its Trust Anchor and new CN conditions. Preflight checks the certificate
CN and CA chain but cannot inspect live IAM policy. Only after both checks pass,
re-enable the profile and immediately run the full setup command with the same
expected CN to prove STS identity; keep using it for later checks while that CN
is active. Disable the profile again if that proof fails. Rotating the dedicated
CA and updating its Trust Anchor is the emergency fallback; the PoC does not
maintain certificate revocation lists.
Never put private-key contents into shell commands, terminal output, `.env`, or
temporary credential files.

The bucket policy requires conditional writes for upload object keys. Presigned
uploads include `If-None-Match: *`, preventing reuse from overwriting an
existing Media Asset.

Logs never contain presigned URLs or AWS credentials.

---

# 19. Mobile UX requirements

The primary learner is not a technical user.

Treat simplicity as a functional requirement.

Prefer:

- large tap targets,
- obvious Play/Pause,
- minimal navigation,
- previous/next lesson,
- seek backward/forward,
- playback speed,
- visible progress,
- Thai text without complex menus,
- background audio,
- eventual offline download.

Avoid desktop-style dense menus and file-management concepts.

---

# 20. Future ElevenLabs integration

PoC:

```text
Thai lesson text
    ↓
ElevenLabs website
    ↓
manual MP3 download
    ↓
admin web direct upload
    ↓
Media Asset + Lesson Audio
```

PoC, scripted alternative (section 3 allows it):

```text
Lesson Text .md file
    ↓
local script: narration script → ElevenLabs API
    ↓
MP3 on disk
    ↓
admin web direct upload
    ↓
Media Asset + Lesson Audio
```

Future:

```text
Admin
  ↓
Hono
  ↓
ElevenLabs API
  ↓
generated MP3
  ↓
Object Storage
  ↓
Media Asset + Lesson Audio
```

Invariant:

> Mobile playback must not care whether MP3 audio was created manually or through the ElevenLabs API.

---

# 21. Future domains

## Quiz

Not part of the current PoC EER.

Possible later entities:

```text
quiz_question
question_translation
answer_option
answer_option_translation
quiz_attempt
quiz_response
```

## Learner state

Not part of the current PoC EER.

Possible later entities:

```text
app_user
lesson_progress
playback_position
quiz_attempt
device_sync
subscription
```

For the PoC, playback position may remain local on the device.

---

# 22. PoC acceptance criteria

## Data

- [ ] `lesson` can be created.
- [ ] `language` is seeded with `da`, `en`, `th`.
- [ ] localized `lesson_text` can be stored.
- [ ] canonical `source` can be stored once.
- [ ] one Source can be associated with multiple Lessons through `lesson_source`.
- [ ] one Lesson can be associated with multiple Sources.

## Media

- [ ] MP3 can be generated manually in ElevenLabs.
- [ ] admin can request upload intent.
- [ ] Backend returns temporary upload authorization.
- [ ] browser uploads directly to object storage.
- [ ] Backend validates the uploaded object.
- [ ] `media_asset` metadata is persisted.
- [ ] `lesson_audio` associates Lesson + Language + Media Asset.
- [ ] audio versioning works.
- [ ] at most one current audio exists per Lesson + Language.

## Mobile

- [ ] React Native can fetch Lessons.
- [ ] localized text can be displayed.
- [ ] current audio playback URL is returned.
- [ ] mobile streams directly from object storage.

## Deployment

- [ ] Backend runs in Docker on Hetzner.
- [ ] PostgreSQL persists data.
- [ ] Caddy terminates HTTPS.
- [ ] PostgreSQL is private.
- [ ] GitHub Actions deploys over SSH.
- [ ] Drizzle migrations run during controlled deployment.
- [ ] production secrets are not committed.

---

# 23. Implementation order

Prefer vertical slices and fast feedback loops.

## Stage 1 — Data foundation

1. Configure pnpm workspace.
2. Start PostgreSQL.
3. Create Hono Data Service.
4. Add Drizzle ORM + Drizzle Kit.
5. Implement the current EER.
6. Generate initial migration.
7. Seed languages.
8. Test constraints and relationships.

## Stage 2 — BFF

1. Create Hono BFF.
2. Add Data Service client.
3. Add admin/mobile route groups.
4. Add validation and error handling.
5. Keep DB access out of BFF.

ADR-0009 later merged the BFF and Data Service into the Backend.

## Stage 3 — Object storage

1. Configure AWS S3.
2. Add storage adapter.
3. Implement upload intent.
4. Implement direct browser upload.
5. Validate object.
6. Persist Media Asset.
7. Persist Lesson Audio.
8. Generate playback URL.

The Stage 3 spec and tickets live in this application repository. One blocking
infrastructure ticket updates the sibling repository's Terraform before the
live S3 tracer runs; the credentials wizard follows that infrastructure work.

## Stage 4 — Admin UI

Design confirmed through the Stage 4 interview and implemented. Stage 4b
revises parts of it (saving, versions, replacement, Draft deletion, and Source
editing); where the two disagree, Stage 4b wins.

Stage 4 serves one trusted admin (the developer) and retains the existing
single-admin authentication model. Multiple administrators, invitations,
roles, permissions management, and approval workflows are out of scope.

Acceptance requires the normal content-authoring workflow entirely through the
browser, without curl or direct database access:

1. Find and list existing Lessons.
2. Create a `DRAFT` Lesson and edit its chapter/version while `DRAFT`.
3. Create and edit localized Lesson Text.
4. Find and create reusable Sources.
5. Attach and detach Sources and edit Lesson Source references.
6. Select and upload an MP3, with visible upload progress.
7. Display current Lesson Audio.
8. Publish the Lesson.

Archiving may also be exposed using the existing lifecycle behavior, but is
not a major Stage 4 workflow.

Admin controls use English. Lesson Text editing supports `da`, `en`, and `th`,
with Thai selected initially. Titles use plain-text inputs and content uses
plain-text textareas; the admin prepares text externally and pastes it into
the editor. Rich-text and WYSIWYG editing are out of scope. Stage 4c makes
content Markdown, still typed or pasted into the plain textarea.

Local browser acceptance against the containerized backend and real AWS S3 is
sufficient. The Backend listener split, the private admin site (ADR-0007), and
other production deployment work remain in Stage 6.

### Authentication and editing

The admin enters `ADMIN_API_TOKEN` into a password field at runtime. Keep it
only in memory, never in the Vite build or persistent browser storage.
Refreshing requires token re-entry; Disconnect clears it. A `401` prompts for
re-entry without discarding unsaved editor state, after which the admin may
retry the operation.

Save Lesson structure, each localized Lesson Text, and each Lesson Source
association explicitly and separately. Show saved/unsaved state, retain edits
on failure, and warn before navigating away with dirty content. Do not autosave
or offer an overall Save or "Save everything and publish" action. Publishing
requires all currently dirty edits to be saved first. Uploading audio requires
the selected Language's Lesson Text changes to be saved first.

Saving a localized Lesson Text that already has current audio in that Language
shows a warning that the narration may no longer match and may need replacing.
The audio stays current; verifying correspondence is the admin's responsibility.
Do not add text revisions, audio-to-text revision linkage, checksums, automatic
stale-audio tracking, or automatic invalidation/detachment/replacement.

### Publication and replacement

Stage 4 adds publication prerequisites: `DRAFT -> PUBLISHED`
requires a Thai (`th`) Lesson Text and at least one Lesson Source. Missing either
must produce a domain-level conflict; the Admin publication checklist reflects
the same requirements. Thai audio and Danish/English Lesson Text remain
optional. Published Lessons may still receive their first audio later.

Published text corrections use a new Draft with explicitly entered
chapter/version, manually pasted Lesson Texts, and manually attached Sources.
Do not add cloning or automatic version allocation. Replacing a published
version requires two explicit actions: archive the current version, then publish
the new Draft. The admin accepts a temporary absence of a published version if
the second action fails. Do not disguise these calls as an atomic Replace
action; a future atomic replacement must be a backend transaction.

Archived Lessons remain readable in the Admin, including their Lesson Texts,
Sources, and current audio playback. Disable every mutation, including editing,
Source association changes, uploads, and publication. Confirm archiving with
an explanation that it is terminal, makes the Lesson read-only, and removes a
Published Lesson from the learner catalogue.

### Sources

Canonical Sources support find/create/reuse only; Stage 4 adds no canonical
Source update or delete capability. Edit only a Draft's Lesson Source page and
section references. Correct a wrong URL by creating/selecting the correct
Source, attaching it, and removing the incorrect association from the Draft.
Use a native date input for `published_at`; blank means unknown and a chosen
date is encoded as midnight UTC for the existing timestamp API.

### Audio display and upload recovery

Add an authenticated Admin audio-read capability for the selected Language,
including on Draft and Archived Lessons. Show current audio version, original filename,
file size, and a native browser audio player. Read current state from the
backend after reload. Return temporary playback authorization so the browser
plays directly from S3; do not reuse the public mobile route. A successful
replacement upload becomes current. Audio history browsing, rollback, selection
of historical replacements, and deletion remain outside Stage 4.

Playback expiry, storage authorization failures, and audio loading errors must
not prevent ordinary Lesson editing or discard dirty form state. Show an
audio-specific error and a **Reload audio** action that obtains fresh playback
authorization for current audio independently of the editor's local state.
Do not continuously refresh Playback URLs in the background. Manual renewal
and restarting playback are acceptable.

Allow one active upload at a time and distinguish Uploading, Finalizing,
Failed / Retry finalization, and Complete states. Keep the Media Asset ID in
memory together with the original Lesson and Language target. If S3 upload
succeeded but completion failed, permit completion retry without uploading
again. An uncertain PUT outcome offers **Check upload / Retry finalization**
using the same Media Asset ID and existing object-validation flow. Never report
success until completion succeeds or silently create a second Upload Intent.
Offer a separate explicit **Start new upload** action when recovery cannot
succeed. Terminal failures such as metadata validation failure explain that
a new upload is required instead of offering repeated finalization retries.

During Uploading and Finalizing, lock the selected Lesson and Language and
disable publishing or archiving that Lesson until Complete or a settled Failed
state. Preserve the original target and Media Asset ID after retryable failure.
Warn before leaving during upload/finalization; navigating to another Lesson or
otherwise leaving with recoverable upload state requires confirmation that
page-local recovery state will be discarded. These are UI workflow restrictions,
not durable upload sessions. Recovery is page-local: refresh recovery, resumable uploads, and
discovery of abandoned `PENDING` Media Assets are out of scope. Retain Stage 3's
abandoned-upload behavior.

Stage 4 must preserve completion idempotency for superseded audio: return the
original version with its actual `isCurrent` value, without creating a version,
promoting the historical rendition, or demoting the actual current audio.

### Catalogue and layout

Use existing unpaginated APIs with client-side filtering. List Lessons with
chapter, version, status, and available Languages; filter by chapter and
status. Filter Sources by URL text. Pagination, title/full-text search, and
server-side filtering are outside Stage 4. Authoring is desktop-first with a
basically responsive layout; dedicated phone authoring is not an acceptance
requirement.

## Stage 4b — Admin revisions

Design confirmed through the 2026-10-11 interview that followed Stage 4's
manual acceptance. The requirements describe agreed scope, not completed
functionality. The spec is `.scratch/admin-revisions-stage-4b/spec.md`. Stage 4b
runs before Stage 5 so that mobile builds on the final contracts.

- Each Language tab has one Save that stores the chapter and that Language's
  Lesson Text in one transaction. Lesson Source references keep their own Save.
- **Create draft** opens a form that asks for the chapter; nothing is written
  until the admin confirms. Published and Archived Lessons offer **Create new
  version**, which copies Lesson Texts, Lesson Sources, and current Lesson
  Audio (sharing its Media Assets, ADR-0008) into a new Draft of the same
  chapter.
- Drafts have no version. Publishing gives one automatically, written
  `major.patch`: 1.0 for a chapter's first publication, and otherwise the admin
  picks **content change** (2.1 → 3.0) or **fix** (2.1 → 2.2), counted from
  the chapter's highest Published or Archived version.
- Publishing over an existing Published version is a replacement: one
  confirmation and one transaction. It is refused when Lesson Texts and
  citations are unchanged. There is no undo; roll back by copying the Archived
  version and replacing again.
- Drafts can be deleted; audio that no other Lesson uses is marked `DELETED`
  and removed from S3. `DRAFT -> ARCHIVED` is removed.
- Canonical Sources become editable (URL and publication date), even when
  Published or Archived Lessons cite them. Sources are still never deleted.
- Every Admin confirmation is shown in the page; only tab close and refresh
  keep the browser's warning.
- The learner sees an "Updated" date (the Lesson's last change: publication or
  audio replacement), never the version. Stage 5 adds the date to the mobile
  contract.

Revised order after ADR-0009 (2026-10-16): commit ticket 05; merge the BFF and
Data Service into the Backend (`.scratch/one-backend/`); build tickets 06 to 08
on the Backend; then ticket 09 accepts Stage 4b and the merged Backend's AWS
identity together on real S3. Stage 6 then deploys the final shape once.

## Stage 4c — Lesson Text formatting

Design confirmed through the 2026-11-22 interview. The requirements describe
agreed scope, not completed functionality. It replaces Stage 4's plain-text
Lesson Text content with Markdown (see Lesson Text in section 4, and
ADR-0011). The shared package and the Admin changes come before Stage 5, which
renders Lesson Text with the same package.

- Lesson Text content is Markdown in the existing `content` column. There is no
  schema change and no migration: existing plain-text content is already valid.
  The Admin still edits it in a plain textarea.
- One shared TypeScript package in `packages/` parses content and defines the
  supported set. The Admin preview and the mobile app both render from it, so
  the preview shows what the learner sees. The Mobile API still returns
  `content` as a string.
- Supported:
  - headings, with the Title always largest: Title > `##` > `###` > body. A `#`
    in content looks like `##`; `####` and deeper look like `###`.
  - paragraphs separated by blank lines; a single newline is a line break.
  - bullet and numbered lists, nested; task-list items show as plain bullets.
  - bold, italic, strikethrough, and `---` as a divider.
  - notes: GitHub alerts `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`,
    `> [!WARNING]` and `> [!CAUTION]`, each with its own colour and a label in
    the Lesson Text's Language. A plain `>` quote is an unlabelled note. An
    unknown kind such as `> [!EXAM]` is an unlabelled note that keeps its
    marker visible, so the preview shows the mistake.
- Everything else is shown as plain text: links (their text), images (their
  alt text), inline code and code blocks, footnotes, and tables (cell after
  cell, row by row). Raw HTML is never rendered. The renderer flattens; the
  Backend does not validate Markdown.

Note labels:

| Kind      | `th`        | `da`      | `en`      |
| --------- | ----------- | --------- | --------- |
| NOTE      | หมายเหตุ     | Bemærk    | Note      |
| TIP       | เคล็ดลับ      | Tip       | Tip       |
| IMPORTANT | สำคัญ        | Vigtigt   | Important |
| WARNING   | คำเตือน      | Advarsel  | Warning   |
| CAUTION   | ข้อควรระวัง    | Forsigtig | Caution   |

Admin:

- **Load .md file** beside Content reads a file in the browser and replaces the
  form's text: a leading `# heading` line becomes the Title and the rest the
  Content; a file without one replaces Content only. Nothing is uploaded. The
  Language's Save stores it as usual, and the unsaved-changes rules apply.
- A read-only preview under the textarea renders the current, unsaved content.
- **Copy as plain text** copies the narration script (section 4) of the current
  content, for pasting into ElevenLabs. Headings are their words, bullet
  markers drop, numbered items keep their numbers, notes read as
  "label: text", `---` becomes a blank line, struck-through text is skipped,
  and blocks are separated by blank lines.

Mobile: lesson text follows Android's system font size, with no in-app
text-size control, and uses line spacing generous enough for Thai vowel and
tone marks.

## Stage 5 — Mobile

The PoC builds and tests for Android only, because the learner uses an Android
phone. Expo keeps iOS possible later; no iOS build, Apple developer account, or
iOS device testing is part of the PoC.

1. Lesson list.
2. Lesson detail, listing the Lesson's Sources with their page and section
   references.
3. Thai text, rendered with the Stage 4c package. It follows Android's system
   font size, with no in-app text-size control, and uses line spacing generous
   enough for Thai vowel and tone marks.
4. audio player.
5. background playback.
6. local resume position.

## Stage 6 — Deployment

0. Split the Backend into a public listener (`/api/mobile/*`) and an unpublished
   admin listener (`/api/admin/*`, port from `BACKEND_ADMIN_PORT`); the public
   listener registers no admin routes (ADR-0007).
1. Dockerfiles.
2. Compose. Open question: does production deploy this repo's
   `docker-compose.yml`, or its own production Compose file in
   `cannyboiz-devops-hub`? The repo file also carries test-only services behind
   the `integration` and `integration-failure` profiles. Revisit
   `restart: unless-stopped` with that decision: today it also restarts
   orphaned local test stacks after Docker restarts.
3. Caddy: a public site for the mobile API and a same-origin admin site
   (Admin static build + `/api/admin/*`) bound to the tailnet; set the S3 CORS
   `admin_production_origin` to the admin site origin.
4. GHCR.
5. GitHub Actions: extend the CI workflow (§17) with the deploy job. The Admin
   build job receives no secrets and leaves `VITE_BACKEND_BASE_URL` unset so
   the Admin calls its page origin.
6. SSH deployment.
7. Drizzle migrations.
8. health checks.
9. Alert the developer by email when the deployed Backend's storage-credential path
   fails. Use a failure signal and notification path independent of the Backend's
   AWS credentials; evaluate Amazon SNS email delivery during Stage 6. This
   alert does not gate the earlier local IAM-user retirement. The same email
   also fires when CloudTrail logs a Roles Anywhere `CreateSession` whose
   `sourceIPAddress` is not the VPS, so a copied workload key is seen when it is
   used (ADR-0009). There is no allow-list: the developer's local live-S3 runs
   trigger it too, which proves the alert works.

---

# 24. Architecture principles

Preserve these unless a deliberate decision changes them.

1. **Object storage owns binary media.**
2. **PostgreSQL owns structured relational data and media metadata.**
3. **The Backend's data module is the only code with direct PostgreSQL access (ADR-0009).**
4. **Drizzle is the schema/query layer.**
5. **The Backend is the orchestration boundary: public for mobile, private for admin (ADR-0007).**
6. **Clients transfer MP3 bytes directly to/from object storage.**
7. **Permanent cloud credentials never reach frontend clients.**
8. **Temporary presigned URLs are not persisted.**
9. **Canonical Sources are reusable and relate to Lessons M:N through `lesson_source`.**
10. **The PoC favors simplicity over premature microservices.**
11. **Manual ElevenLabs generation is valid for the PoC.**
12. **Deployment should remain inexpensive enough for the existing VPS.**
13. **Technology choices must remain explainable engineering decisions.**
14. **User experience takes priority over adding technology for its own sake.**

---

# 25. Agent skills

This repository is intended to work with Matt Pocock's `mattpocock/skills` workflow in Codex.

## Initial setup

Install the selected skills for Codex and include:

```text
setup-matt-pocock-skills
```

Then run once per repository:

```text
/setup-matt-pocock-skills
```

Use this document as the canonical domain document unless repository setup explicitly chooses another location.

## Recommended skills for this project

### `grill-with-docs`

Use before committing significant unresolved architecture/domain decisions, especially:

- EER changes,
- service-boundary changes,
- authentication design,
- storage architecture,
- quiz/user domain additions.

Update this context and create an ADR when the result is a durable architectural decision.

### `domain-modeling`

Use when domain vocabulary or relationships change, such as:

```text
Lesson ↔ Source
Lesson Audio semantics
Source reference semantics
Quiz domain
Progress domain
```

### `to-spec`

Use after feature requirements are sufficiently resolved.

Good candidates:

```text
Implement PoC database schema
Implement direct object-storage upload
Implement mobile audio playback
Implement Source association editor
```

### `to-tickets`

Use when a spec is larger than one safe implementation slice.

Prefer tracer-bullet slices with explicit blocking relationships.

### `implement`

Use to execute an agreed spec/ticket set while preserving this document's architecture principles.

### `tdd`

Use at meaningful seams:

- Admin API and Mobile API behavior,
- relational constraints,
- API validation,
- storage adapter behavior,
- upload-completion state transitions.

Prefer red → green → refactor.

### `code-review`

Run before considering a significant implementation complete.

Review both repository standards and fidelity to the originating spec.

### `diagnosing-bugs`

Use for non-obvious bugs. Build a reproducible failing feedback loop before changing code.

### `research`

Use for current third-party implementation questions involving primary documentation:

```text
Hono
Drizzle ORM / Drizzle Kit
AWS S3 presigned upload
ElevenLabs
Expo background audio
```

### `wizard`

Use for human-only infrastructure steps such as provisioning cloud storage, entering credentials, configuring provider CORS, adding GitHub secrets, or DNS setup.

### `improve-codebase-architecture`

Use periodically after meaningful implementation exists. Do not use it to justify speculative restructuring before the PoC works.

---

# 26. Architecture decision records

Accepted:

```text
0001 - Require localized Lesson Text before Lesson Audio
0002 - Allow pending Media Assets without Lesson Audio
0003 - Use a container-first local application runtime
0004 - Use AWS S3 for PoC object storage
0005 - Transfer media directly between clients and S3
0006 - Use IAM Roles Anywhere for the external BFF workload
0007 - Serve the Admin from a private, same-origin admin site
0008 - Share Media Assets between Lesson versions
0009 - Merge the BFF and Data Service into one Backend
0010 - Version the audio bucket
0011 - Store Lesson Text content as Markdown, defined by one shared package
0012 - Draft Lesson Texts in English, then translate them
```

Consider additional ADRs when these decisions become final and retain useful
trade-off context:

```text
Use Hono + Drizzle instead of .NET + EF Core
Model Lesson ↔ Source as M:N via lesson_source
```

Do not create ADRs for trivial implementation details.

---

# 27. Codex rules

When working in this repository:

- Read this file before domain/schema changes.
- Preserve the domain language above.
- Do not silently resolve **Flagged ambiguities**.
- Do not add a new service, queue, database, or cloud provider without a concrete requirement.
- Do not import Drizzle or `pg` outside the data package; the Backend reaches
  PostgreSQL only through the data module.
- Keep data module operations free of HTTP; map outcomes to Problem Details in
  the Backend's routes.
- Do not store audio bytes in PostgreSQL.
- Do not proxy ordinary MP3 transfer through the VPS.
- Do not store presigned URLs.
- Do not duplicate canonical Sources per Lesson.
- Do not introduce quiz/user tables until their feature is being implemented.
- Prefer small vertical slices.
- Prefer explicit DB constraints for invariants.
- Keep production migrations committed and reviewable.
- Keep secrets out of Git.
- Ask before changing an architecture decision recorded here or in an ADR.

Immediate target:

> **Localized Lesson → reusable Sources → manually generated MP3 → direct object-storage upload → persisted metadata → React Native playback.**
