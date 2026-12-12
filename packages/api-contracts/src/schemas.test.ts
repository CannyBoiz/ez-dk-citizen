import assert from "node:assert/strict";
import { test } from "node:test";

import {
  adminLessonAudioResponseSchema,
  completeMediaAssetRequestSchema,
  completeMediaAssetResponseSchema,
  createLessonRequestSchema,
  createSourceRequestSchema,
  createUploadIntentRequestSchema,
  languageQuerySchema,
  lessonDetailSchema,
  lessonIdParamsSchema,
  lessonSummarySchema,
  livenessResponseSchema,
  mediaAssetIdParamsSchema,
  mobileLessonDetailSchema,
  mobileLessonSummarySchema,
  patchLessonRequestSchema,
  problemDetailsSchema,
  raiseVersion,
  readinessResponseSchema,
  sourceIdParamsSchema,
  updateSourceRequestSchema,
  uploadIntentResponseSchema,
  upsertLessonSourceRequestSchema,
  upsertLessonTextRequestSchema,
} from "./schemas.ts";

test("health contracts reject response drift", () => {
  assert.deepEqual(livenessResponseSchema.parse({ status: "ok" }), {
    status: "ok",
  });
  assert.deepEqual(readinessResponseSchema.parse({ status: "unavailable" }), {
    status: "unavailable",
  });
  assert.throws(() => livenessResponseSchema.parse({ status: "unavailable" }));
  assert.throws(() => readinessResponseSchema.parse({ status: "unknown" }));
});

test("path, query, and Problem Details contracts are strict", () => {
  assert.deepEqual(lessonIdParamsSchema.parse({ lessonId: "7" }), {
    lessonId: 7,
  });
  assert.deepEqual(mediaAssetIdParamsSchema.parse({ mediaAssetId: "9" }), {
    mediaAssetId: 9,
  });
  assert.deepEqual(languageQuerySchema.parse({ language: "th" }), {
    language: "th",
  });
  assert.throws(() => lessonIdParamsSchema.parse({ lessonId: "0" }));
  assert.throws(() =>
    mediaAssetIdParamsSchema.parse({ mediaAssetId: "not-an-id" }),
  );
  assert.throws(() => languageQuerySchema.parse({ language: "" }));
  assert.throws(() =>
    problemDetailsSchema.parse({ status: 422, code: "validation_failed" }),
  );
});

test("Upload Intent contracts accept only one safe declared MP3", () => {
  const input = {
    lessonId: 7,
    languageCode: "th",
    originalFilename: "lesson.mp3",
    contentType: "audio/mpeg",
    sizeBytes: 50 * 1024 * 1024,
    checksumSha256: "LXEWQrcmsEQBYnyp+6wy9chTD7GQPMTbAiWHF5IaSIE=",
  };
  assert.deepEqual(createUploadIntentRequestSchema.parse(input), input);
  const { checksumSha256: _checksum, ...withoutChecksum } = input;
  for (const invalid of [
    withoutChecksum,
    { ...input, checksumSha256: "a".repeat(64) },
    { ...input, checksumSha256: input.checksumSha256.slice(0, -1) },
  ])
    assert.throws(() => createUploadIntentRequestSchema.parse(invalid));
  assert.throws(() =>
    createUploadIntentRequestSchema.parse({ ...input, sizeBytes: 0 }),
  );
  assert.throws(() =>
    createUploadIntentRequestSchema.parse({
      ...input,
      sizeBytes: 50 * 1024 * 1024 + 1,
    }),
  );
  assert.throws(() =>
    createUploadIntentRequestSchema.parse({
      ...input,
      originalFilename: "lesson.wav",
    }),
  );
  assert.throws(() =>
    createUploadIntentRequestSchema.parse({ ...input, extra: true }),
  );

  assert.deepEqual(
    uploadIntentResponseSchema.parse({
      mediaAssetId: 1,
      uploadUrl: "https://bucket.example/audio.mp3",
      uploadHeaders: {
        "Content-Type": "audio/mpeg",
        "Content-Length": "1",
        "If-None-Match": "*",
        "x-amz-checksum-sha256": "LXEWQrcmsEQBYnyp+6wy9chTD7GQPMTbAiWHF5IaSIE=",
      },
      expiresAt: "2026-01-01T00:15:00.000Z",
    }).mediaAssetId,
    1,
  );
});

test("Media Asset completion contracts keep storage locators internal", () => {
  const completion = {
    mediaAsset: {
      id: 1,
      status: "READY",
      contentType: "audio/mpeg",
      sizeBytes: 1,
      durationMs: null,
      uploadedAt: "2026-01-01T00:00:00.000Z",
    },
    lessonAudio: {
      id: 2,
      lessonId: 7,
      languageCode: "th",
      audioVersion: 1,
      isCurrent: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  };
  assert.deepEqual(
    completeMediaAssetRequestSchema.parse({ lessonId: 7, languageCode: "th" }),
    { lessonId: 7, languageCode: "th" },
  );
  assert.deepEqual(
    completeMediaAssetResponseSchema.parse(completion),
    completion,
  );
  const superseded = {
    ...completion,
    lessonAudio: { ...completion.lessonAudio, isCurrent: false },
  };
  assert.deepEqual(
    completeMediaAssetResponseSchema.parse(superseded),
    superseded,
  );
  assert.throws(() =>
    completeMediaAssetResponseSchema.parse({
      ...completion,
      lessonAudio: { ...completion.lessonAudio, isCurrent: "false" },
    }),
  );
  assert.throws(() =>
    completeMediaAssetRequestSchema.parse({
      lessonId: 7,
      languageCode: "th",
      extra: true,
    }),
  );
  assert.throws(() =>
    completeMediaAssetResponseSchema.parse({
      ...completion,
      mediaAsset: { ...completion.mediaAsset, objectKey: "audio/private.mp3" },
    }),
  );
});

test("Published Lesson audio stays private until the mobile projection", () => {
  const currentAudio = {
    mediaAssetId: 2,
    audioVersion: 1,
    objectKey: "audio/123e4567-e89b-12d3-a456-426614174000.mp3",
    contentType: "audio/mpeg" as const,
    sizeBytes: 1,
    durationMs: null,
  };

  assert.throws(() =>
    mobileLessonDetailSchema.parse({
      id: 1,
      chapter: 1,
      version: 1,
      versionPatch: 0,
      languageCode: "th",
      title: "ไทย",
      content: "เนื้อหา",
      availableLanguageCodes: ["th"],
      lessonSources: [],
      audio: { ...currentAudio, playbackUrl: "https://storage.example/play" },
    }),
  );
  assert.deepEqual(
    mobileLessonDetailSchema.parse({
      id: 1,
      chapter: 1,
      version: 1,
      versionPatch: 0,
      languageCode: "th",
      title: "ไทย",
      content: "เนื้อหา",
      availableLanguageCodes: ["th"],
      lessonSources: [],
      audio: {
        mediaAssetId: 2,
        audioVersion: 1,
        contentType: "audio/mpeg",
        sizeBytes: 1,
        durationMs: null,
        playbackUrl: "https://storage.example/play",
        playbackExpiresAt: "2026-01-01T01:00:00.000Z",
      },
    }),
    {
      id: 1,
      chapter: 1,
      version: 1,
      versionPatch: 0,
      languageCode: "th",
      title: "ไทย",
      content: "เนื้อหา",
      availableLanguageCodes: ["th"],
      lessonSources: [],
      audio: {
        mediaAssetId: 2,
        audioVersion: 1,
        contentType: "audio/mpeg",
        sizeBytes: 1,
        durationMs: null,
        playbackUrl: "https://storage.example/play",
        playbackExpiresAt: "2026-01-01T01:00:00.000Z",
      },
    },
  );
});

test("admin current audio keeps storage identity internal and requires fresh playback", () => {
  const current = {
    mediaAssetId: 2,
    audioVersion: 3,
    originalFilename: "chapter-1-th.mp3",
    objectKey: "audio/123e4567-e89b-12d3-a456-426614174000.mp3",
    contentType: "audio/mpeg" as const,
    sizeBytes: 1024,
    durationMs: null,
  };
  const { objectKey: _objectKey, ...visible } = current;
  const audio = {
    ...visible,
    durationMs: 61_000,
    playbackUrl: "https://storage.example/play",
    playbackExpiresAt: "2026-01-01T01:00:00.000Z",
  };
  assert.deepEqual(adminLessonAudioResponseSchema.parse({ audio }), { audio });
  assert.deepEqual(adminLessonAudioResponseSchema.parse({ audio: null }), {
    audio: null,
  });
  for (const leaked of [
    { objectKey: current.objectKey },
    { storageProvider: "s3" },
    { storageContainer: "bucket" },
    { unexpected: true },
  ]) {
    assert.throws(() =>
      adminLessonAudioResponseSchema.parse({ audio: { ...audio, ...leaked } }),
    );
  }
  for (const required of ["playbackUrl", "playbackExpiresAt"] as const) {
    const { [required]: _omitted, ...incomplete } = audio;
    assert.throws(() =>
      adminLessonAudioResponseSchema.parse({ audio: incomplete }),
    );
  }
  assert.throws(() => adminLessonAudioResponseSchema.parse({}));
  assert.throws(() =>
    adminLessonAudioResponseSchema.parse({ audio: null, extra: true }),
  );
});

test("Lesson transport contracts are strict and keep database fields private", () => {
  assert.deepEqual(createLessonRequestSchema.parse({ chapter: 1 }), {
    chapter: 1,
  });
  assert.throws(() =>
    createLessonRequestSchema.parse({ chapter: 1, version: 2 }),
  );
  assert.throws(() =>
    createLessonRequestSchema.parse({ chapter: 1, status: "DRAFT" }),
  );
  assert.throws(() => createLessonRequestSchema.parse({ chapter: 0 }));
  assert.throws(() =>
    lessonDetailSchema.parse({
      id: 1,
      chapter: 1,
      version: null,
      versionPatch: null,
      status: "DRAFT",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      availableLanguageCodes: [],
      lessonTexts: [],
      lessonSources: [],
      databaseRow: true,
    }),
  );
});

test("a Lesson is created either for a chapter or as a new version copied from another Lesson", () => {
  assert.deepEqual(createLessonRequestSchema.parse({ copyFromLessonId: 7 }), {
    copyFromLessonId: 7,
  });
  for (const invalid of [
    { copyFromLessonId: 0 },
    { copyFromLessonId: 1.5 },
    { copyFromLessonId: "7" },
    // A new version keeps the original's chapter.
    { chapter: 2, copyFromLessonId: 7 },
    { copyFromLessonId: 7, extra: true },
    {},
  ]) {
    assert.equal(
      createLessonRequestSchema.safeParse(invalid).success,
      false,
      JSON.stringify(invalid),
    );
  }
});

test("Lesson versions are a positive major and a non-negative patch, both absent on Drafts", () => {
  const summary = {
    id: 1,
    chapter: 1,
    status: "PUBLISHED" as const,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    availableLanguageCodes: [],
  };
  const detail = { ...summary, lessonTexts: [], lessonSources: [] };
  for (const schema of [lessonSummarySchema, lessonDetailSchema]) {
    const lesson = schema === lessonSummarySchema ? summary : detail;
    for (const [version, versionPatch] of [
      [null, null],
      [1, 0],
      [2, 1],
      [1, 10],
    ]) {
      assert.deepEqual(schema.parse({ ...lesson, version, versionPatch }), {
        ...lesson,
        version,
        versionPatch,
      });
    }
    for (const [version, versionPatch] of [
      [1, null],
      [null, 0],
      [0, 0],
      [1, -1],
      [1, 0.5],
    ]) {
      assert.throws(
        () => schema.parse({ ...lesson, version, versionPatch }),
        undefined,
        `${version}.${versionPatch} was accepted`,
      );
    }
    assert.throws(() => schema.parse({ ...lesson, version: 1 }));
  }

  const mobile = { id: 1, chapter: 1, languageCode: "th", title: "ไทย" };
  assert.deepEqual(
    mobileLessonSummarySchema.parse({ ...mobile, version: 2, versionPatch: 1 }),
    { ...mobile, version: 2, versionPatch: 1 },
  );
  for (const versionPatch of [null, undefined, -1]) {
    assert.throws(() =>
      mobileLessonSummarySchema.parse({ ...mobile, version: 2, versionPatch }),
    );
  }
  assert.throws(() =>
    mobileLessonSummarySchema.parse({
      ...mobile,
      version: null,
      versionPatch: null,
    }),
  );
});

test("Lesson Text upserts require non-blank strict content", () => {
  assert.deepEqual(
    upsertLessonTextRequestSchema.parse({ title: "Titel", content: "Indhold" }),
    { title: "Titel", content: "Indhold" },
  );
  assert.deepEqual(
    upsertLessonTextRequestSchema.parse({
      title: " Titel ",
      content: " Indhold ",
    }),
    { title: " Titel ", content: " Indhold " },
  );
  assert.throws(() =>
    upsertLessonTextRequestSchema.parse({ title: " ", content: "Indhold" }),
  );
  assert.throws(() =>
    upsertLessonTextRequestSchema.parse({
      title: "Titel",
      content: "",
      extra: true,
    }),
  );
});

test("Lesson patches are strict and non-empty", () => {
  assert.deepEqual(
    patchLessonRequestSchema.parse({ chapter: 2, status: "PUBLISHED" }),
    { chapter: 2, status: "PUBLISHED" },
  );
  assert.throws(() => patchLessonRequestSchema.parse({}));
  assert.throws(() => patchLessonRequestSchema.parse({ chapter: undefined }));
  assert.throws(() => patchLessonRequestSchema.parse({ chapter: 0 }));
  assert.throws(() => patchLessonRequestSchema.parse({ version: 2 }));
  assert.throws(() =>
    patchLessonRequestSchema.parse({ status: "DRAFT", extra: true }),
  );
});

test("a Lesson command carries one Language's whole, non-blank Lesson Text", () => {
  const text = { languageCode: "da", title: "Titel", content: "Indhold" };
  assert.deepEqual(patchLessonRequestSchema.parse({ text }), { text });
  assert.deepEqual(patchLessonRequestSchema.parse({ chapter: 2, text }), {
    chapter: 2,
    text,
  });
  for (const field of ["title", "content"] as const) {
    const result = patchLessonRequestSchema.safeParse({
      chapter: 2,
      text: { ...text, [field]: " " },
    });
    assert.deepEqual(
      result.error?.issues.map((issue) => issue.path),
      [["text", field]],
    );
  }
  for (const invalid of [
    { languageCode: "da", title: "Titel" },
    { ...text, languageCode: "" },
    { ...text, extra: true },
  ]) {
    assert.throws(() => patchLessonRequestSchema.parse({ text: invalid }));
  }
});

test("only a publication carries a change kind, and only content or fix", () => {
  for (const changeKind of ["content", "fix"] as const) {
    assert.deepEqual(
      patchLessonRequestSchema.parse({ status: "PUBLISHED", changeKind }),
      { status: "PUBLISHED", changeKind },
    );
  }
  assert.throws(() =>
    patchLessonRequestSchema.parse({
      status: "PUBLISHED",
      changeKind: "minor",
    }),
  );
  for (const body of [
    { changeKind: "fix" },
    { chapter: 2, changeKind: "content" },
    { status: "ARCHIVED", changeKind: "fix" },
    { status: "DRAFT", changeKind: "content" },
  ]) {
    const result = patchLessonRequestSchema.safeParse(body);
    assert.equal(result.success, false, JSON.stringify(body));
    if (body.chapter === undefined && body.status === undefined) continue;
    assert.deepEqual(
      result.error?.issues.map((issue) => issue.path),
      [["changeKind"]],
    );
  }
});

test("a content change raises major and resets patch", () => {
  assert.deepEqual(raiseVersion({ version: 2, versionPatch: 1 }, "content"), {
    version: 3,
    versionPatch: 0,
  });
});

test("a fix raises patch and keeps major", () => {
  assert.deepEqual(raiseVersion({ version: 2, versionPatch: 1 }, "fix"), {
    version: 2,
    versionPatch: 2,
  });
});

test("only a publication names the Published Lesson it replaces, by its ID", () => {
  assert.deepEqual(
    patchLessonRequestSchema.parse({
      status: "PUBLISHED",
      changeKind: "fix",
      replacesLessonId: 7,
    }),
    { status: "PUBLISHED", changeKind: "fix", replacesLessonId: 7 },
  );
  for (const replacesLessonId of [0, -1, 1.5, "7", null]) {
    assert.throws(
      () =>
        patchLessonRequestSchema.parse({
          status: "PUBLISHED",
          replacesLessonId,
        }),
      undefined,
      String(replacesLessonId),
    );
  }
  for (const body of [
    { replacesLessonId: 7 },
    { chapter: 2, replacesLessonId: 7 },
    { status: "ARCHIVED", replacesLessonId: 7 },
  ]) {
    const result = patchLessonRequestSchema.safeParse(body);
    assert.equal(result.success, false, JSON.stringify(body));
    if (body.chapter === undefined && body.status === undefined) continue;
    assert.deepEqual(
      result.error?.issues.map((issue) => issue.path),
      [["replacesLessonId"]],
    );
  }
});

test("Source contracts accept only trimmed HTTP URLs and offset timestamps", () => {
  assert.deepEqual(
    createSourceRequestSchema.parse({
      url: " https://example.com/source ",
      publishedAt: "2026-01-01T02:00:00+02:00",
    }),
    {
      url: "https://example.com/source",
      publishedAt: "2026-01-01T02:00:00+02:00",
    },
  );
  assert.deepEqual(
    createSourceRequestSchema.parse({
      url: "http://example.com",
      publishedAt: null,
    }),
    { url: "http://example.com", publishedAt: null },
  );
  assert.throws(() =>
    createSourceRequestSchema.parse({
      url: "ftp://example.com",
      publishedAt: null,
    }),
  );
  assert.throws(() =>
    createSourceRequestSchema.parse({ url: "/source", publishedAt: null }),
  );
  assert.throws(() =>
    createSourceRequestSchema.parse({
      url: "https://example.com",
      publishedAt: "2026-01-01T00:00:00",
    }),
  );
  assert.throws(() =>
    createSourceRequestSchema.parse({
      url: "https://example.com",
      publishedAt: null,
      extra: true,
    }),
  );
});

test("Source updates change the URL, the publication date, or both, validated as on creation", () => {
  assert.deepEqual(
    updateSourceRequestSchema.parse({ url: " https://example.com/moved " }),
    { url: "https://example.com/moved" },
  );
  assert.deepEqual(updateSourceRequestSchema.parse({ publishedAt: null }), {
    publishedAt: null,
  });
  assert.deepEqual(
    updateSourceRequestSchema.parse({
      url: "http://example.com",
      publishedAt: "2026-01-01T02:00:00+02:00",
    }),
    { url: "http://example.com", publishedAt: "2026-01-01T02:00:00+02:00" },
  );
  for (const body of [
    {},
    { url: "ftp://example.com" },
    { url: "/source" },
    { url: null },
    { publishedAt: "2026-01-01T00:00:00" },
    { url: "https://example.com", extra: true },
  ]) {
    assert.equal(
      updateSourceRequestSchema.safeParse(body).success,
      false,
      JSON.stringify(body),
    );
  }
  assert.deepEqual(sourceIdParamsSchema.parse({ sourceId: "7" }), {
    sourceId: 7,
  });
  assert.throws(() => sourceIdParamsSchema.parse({ sourceId: "0" }));
});

test("Lesson Source upserts allow absent locators but reject invalid pages", () => {
  assert.deepEqual(upsertLessonSourceRequestSchema.parse({}), {});
  assert.deepEqual(
    upsertLessonSourceRequestSchema.parse({
      pageFrom: 2,
      pageTo: 3,
      sectionReference: null,
    }),
    { pageFrom: 2, pageTo: 3, sectionReference: null },
  );
  assert.throws(() => upsertLessonSourceRequestSchema.parse({ pageFrom: 0 }));
  assert.throws(() =>
    upsertLessonSourceRequestSchema.parse({ pageFrom: 4, pageTo: 3 }),
  );
  assert.throws(() =>
    upsertLessonSourceRequestSchema.parse({ pageFrom: null, extra: true }),
  );
});
