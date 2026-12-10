import assert from "node:assert/strict";
import { test } from "node:test";
import {
  livenessResponseSchema,
  readinessResponseSchema,
} from "@ez-dk-citizen/api-contracts";

import { createBackendApp } from "../app.ts";
import { createFakeStorage } from "../testing/storage.ts";

test("Backend health is independent of PostgreSQL", async () => {
  let checks = 0;
  const app = createBackendApp(
    async () => {
      checks += 1;
    },
    { storage: createFakeStorage() },
  );

  const response = await app.request("/health");

  assert.equal(response.status, 200);
  livenessResponseSchema.parse(await response.json());
  assert.equal(checks, 0);
});

test("Backend readiness reflects PostgreSQL", async (context) => {
  await context.test("ready", async () => {
    const app = createBackendApp(async () => undefined, {
      storage: createFakeStorage(),
    });
    const response = await app.request("/ready");

    assert.equal(response.status, 200);
    assert.deepEqual(readinessResponseSchema.parse(await response.json()), {
      status: "ok",
    });
  });

  await context.test("unavailable", async () => {
    const app = createBackendApp(
      async () => {
        throw new Error("PostgreSQL is unavailable");
      },
      { storage: createFakeStorage() },
    );
    const response = await app.request("/ready");

    assert.equal(response.status, 503);
    assert.deepEqual(readinessResponseSchema.parse(await response.json()), {
      status: "unavailable",
    });
  });
});
