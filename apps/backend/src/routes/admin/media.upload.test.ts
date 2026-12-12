import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { problemDetailsSchema } from "@ez-dk-citizen/api-contracts";
import { fail, mediaAssetSchema, ok } from "@ez-dk-citizen/data";

import { createBackendApp } from "../../app.ts";
import type { UploadInput } from "../../storage.ts";
import { createTestDataModule } from "../../testing/data-module.ts";
import {
  createFakeStorage,
  fakeUploadAuthorization,
} from "../../testing/storage.ts";

// The SHA-256 of the one byte "x".
const checksumSha256 = "LXEWQrcmsEQBYnyp+6wy9chTD7GQPMTbAiWHF5IaSIE=";

test("Backend creates a pending Media Asset before a signed MP3 Upload Intent", async () => {
  const calls: string[] = [];
  const createUploadAuthorization = mock.fn(async (input: UploadInput) => {
    calls.push("sign");
    return fakeUploadAuthorization(input);
  });
  const app = createBackendApp(async () => undefined, {
    adminApiToken: "admin-token",
    storage: createFakeStorage({ createUploadAuthorization }),
    data: createTestDataModule({
      async createPendingMediaAsset(input) {
        calls.push("persist");
        assert.equal(input.languageCode, "th");
        assert.equal(input.storageProvider, "s3");
        assert.equal(input.storageContainer, "citizenship-audio");
        assert.match(input.objectKey, /^audio\/[0-9a-f-]{36}\.mp3$/);
        const { languageCode: _languageCode, ...mediaAsset } = input;
        return ok(
          mediaAssetSchema.parse({
            id: 9,
            ...mediaAsset,
            status: "PENDING",
            durationMs: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            uploadedAt: null,
          }),
        );
      },
    }),
  });

  const response = await app.request("/api/admin/media/upload-intents", {
    method: "POST",
    headers: {
      Authorization: "Bearer admin-token",
      "Content-Type": "application/json",
      "X-Request-ID": "upload-request",
    },
    body: JSON.stringify({
      lessonId: 7,
      languageCode: "th",
      originalFilename: "lesson.mp3",
      contentType: "audio/mpeg",
      sizeBytes: 50 * 1024 * 1024,
      checksumSha256,
    }),
  });

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("x-request-id"), "upload-request");
  const intent = await response.json();
  assert.deepEqual(Object.keys(intent).sort(), [
    "expiresAt",
    "mediaAssetId",
    "uploadHeaders",
    "uploadUrl",
  ]);
  assert.equal(intent.mediaAssetId, 9);
  assert.deepEqual(intent.uploadHeaders, {
    "Content-Type": "audio/mpeg",
    "Content-Length": String(50 * 1024 * 1024),
    "If-None-Match": "*",
    "x-amz-checksum-sha256": checksumSha256,
  });
  assert.match(intent.uploadUrl, /^https:\/\/storage\.invalid\/audio\//);
  assert.ok(Date.parse(intent.expiresAt) > Date.now() + 14 * 60 * 1_000);
  assert.ok(Date.parse(intent.expiresAt) <= Date.now() + 15 * 60 * 1_000);
  assert.deepEqual(calls, ["persist", "sign"]);
  assert.equal(createUploadAuthorization.mock.callCount(), 1);

  const unauthorized = await app.request("/api/admin/media/upload-intents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(unauthorized.status, 401);

  const invalid = await app.request("/api/admin/media/upload-intents", {
    method: "POST",
    headers: {
      Authorization: "Bearer admin-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      lessonId: 7,
      languageCode: "th",
      originalFilename: "lesson.wav",
      contentType: "audio/mpeg",
      sizeBytes: 0,
      extra: true,
    }),
  });
  assert.equal(invalid.status, 422);
  assert.equal(
    problemDetailsSchema.parse(await invalid.json()).code,
    "validation_failed",
  );
  for (const badChecksum of [
    {},
    { checksumSha256: "" },
    { checksumSha256: "a".repeat(64) },
    { checksumSha256: checksumSha256.slice(0, -1) },
  ]) {
    const refused = await app.request("/api/admin/media/upload-intents", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        lessonId: 7,
        languageCode: "th",
        originalFilename: "lesson.mp3",
        contentType: "audio/mpeg",
        sizeBytes: 1,
        ...badChecksum,
      }),
    });
    assert.equal(refused.status, 422);
    assert.equal(
      problemDetailsSchema.parse(await refused.json()).code,
      "validation_failed",
    );
  }
  assert.equal(createUploadAuthorization.mock.callCount(), 1);
});

test("Backend accepts a test-only Upload Intent object-key generator", async () => {
  const createUploadAuthorization = mock.fn(fakeUploadAuthorization);
  const app = createBackendApp(async () => undefined, {
    adminApiToken: "admin-token",
    storage: createFakeStorage({
      container: "smoke-bucket",
      createUploadAuthorization,
    }),
    objectKeyGenerator: () => "smoke/123e4567-e89b-12d3-a456-426614174000.mp3",
    data: createTestDataModule({
      async createPendingMediaAsset(input) {
        assert.equal(input.storageContainer, "smoke-bucket");
        assert.equal(
          input.objectKey,
          "smoke/123e4567-e89b-12d3-a456-426614174000.mp3",
        );
        const { languageCode: _languageCode, ...mediaAsset } = input;
        return ok(
          mediaAssetSchema.parse({
            id: 10,
            ...mediaAsset,
            status: "PENDING",
            durationMs: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            uploadedAt: null,
          }),
        );
      },
    }),
  });

  const response = await app.request("/api/admin/media/upload-intents", {
    method: "POST",
    headers: {
      Authorization: "Bearer admin-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      lessonId: 7,
      languageCode: "th",
      originalFilename: "lesson.mp3",
      contentType: "audio/mpeg",
      sizeBytes: 1,
      checksumSha256,
    }),
  });

  assert.equal(response.status, 201);
  assert.deepEqual(
    createUploadAuthorization.mock.calls.map((call) => call.arguments[0]),
    [
      {
        key: "smoke/123e4567-e89b-12d3-a456-426614174000.mp3",
        contentType: "audio/mpeg",
        sizeBytes: 1,
        checksumSha256,
      },
    ],
  );
});

test("Backend does not sign when pending Media Asset persistence fails", async () => {
  const createUploadAuthorization = mock.fn(fakeUploadAuthorization);
  const app = createBackendApp(async () => undefined, {
    adminApiToken: "admin-token",
    storage: createFakeStorage({ createUploadAuthorization }),
    data: createTestDataModule({
      async createPendingMediaAsset() {
        return fail("unsupported_language");
      },
    }),
  });
  const response = await app.request("/api/admin/media/upload-intents", {
    method: "POST",
    headers: {
      Authorization: "Bearer admin-token",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      lessonId: 7,
      languageCode: "zz",
      originalFilename: "lesson.mp3",
      contentType: "audio/mpeg",
      sizeBytes: 1,
      checksumSha256,
    }),
  });

  assert.equal(response.status, 422);
  const refusal = await response.json();
  assert.equal(refusal.code, "unsupported_language");
  assert.equal(refusal.detail, "Language is not supported.");
  assert.equal(createUploadAuthorization.mock.callCount(), 0);
});

test("Backend leaves a pending Media Asset and logs safely when storage signing fails", async (context) => {
  const log = context.mock.method(console, "log", () => undefined);
  for (const [name, status, code, detail] of [
    [
      "CredentialsProviderError",
      503,
      "storage_unavailable",
      "Storage is unavailable.",
    ],
    ["TimeoutError", 504, "storage_timeout", "Storage timed out."],
    ["NotFound", 503, "storage_unavailable", "Storage is unavailable."],
  ] as const) {
    log.mock.resetCalls();
    const storage = createFakeStorage({
      async createUploadAuthorization() {
        throw Object.assign(
          new Error("secret-token https://s3.invalid/?X-Amz-Signature=secret"),
          {
            name,
            $metadata: { requestId: "aws-signing-request" },
          },
        );
      },
    });
    const app = createBackendApp(async () => undefined, {
      adminApiToken: "admin-token",
      storage,
      data: createTestDataModule({
        async createPendingMediaAsset() {
          return ok(
            mediaAssetSchema.parse({
              id: 10,
              storageProvider: "s3",
              storageContainer: "citizenship-audio",
              objectKey: "audio/123e4567-e89b-12d3-a456-426614174000.mp3",
              originalFilename: "lesson.mp3",
              contentType: "audio/mpeg",
              sizeBytes: 1,
              status: "PENDING",
              durationMs: null,
              createdAt: "2026-01-01T00:00:00.000Z",
              uploadedAt: null,
            }),
          );
        },
      }),
    });
    const response = await app.request("/api/admin/media/upload-intents", {
      method: "POST",
      headers: {
        Authorization: "Bearer admin-token",
        "Content-Type": "application/json",
        "X-Request-ID": "signing-request",
      },
      body: JSON.stringify({
        lessonId: 7,
        languageCode: "th",
        originalFilename: "lesson.mp3",
        contentType: "audio/mpeg",
        sizeBytes: 1,
        checksumSha256,
      }),
    });

    assert.equal(response.status, status, name);
    const failure = problemDetailsSchema.parse(await response.json());
    assert.equal(failure.code, code, name);
    assert.equal(failure.detail, detail, name);
    assert.equal(failure.requestId, "signing-request", name);
    const events = log.mock.calls.map((call) =>
      JSON.parse(String(call.arguments[0])),
    );
    assert.deepEqual(
      events.find((event) => event.operation === "upload"),
      {
        requestId: "signing-request",
        operation: "upload",
        mediaAssetId: 10,
        storageErrorCode: name,
        storageRequestId: "aws-signing-request",
      },
      name,
    );
    const output = JSON.stringify({ events, failure });
    for (const secret of [
      "secret-token",
      "X-Amz-Signature",
      "admin-token",
      "lesson.mp3",
    ]) {
      assert.equal(output.includes(secret), false, `${name}:${secret}`);
    }
  }
});
