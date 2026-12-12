---
status: accepted
---

# Admin tests run on a fake Backend

The Admin's tests render the whole App over `fakeBackend`, an in-memory stand-in
at the Admin's `Network` seam, instead of over the real Backend. Running them
against `createBackendApp` on the real data module was considered and rejected:
the Admin's tests would leave the offline `pnpm test` for the Docker Postgres
tier, and the Admin would depend on the Backend app package. What both sides
rely on is shared through `api-contracts` instead (the versioning arithmetic and
the problem-code enum), so a rule changed on the Backend fails the Admin's
typecheck rather than drifting from the fake's copy.

## Consequences

- A rule the Admin predicts or reacts to, such as the version a publication will
  get or a problem code it branches on, lives in `api-contracts`, not in a copy
  in the Admin or the fake.
- Backend rules are proven by the Backend's route and integration tests. The
  fake may still answer what the real Backend would, by hand, and tests force
  rarer outcomes through `override`.
