// What the Admin knows about current Lesson Audio, at the hook: audio reads are answered in
// whatever order the test gives them.
import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { expect, test } from "vitest";

import type { Call } from "../../shared/lib/backend";
import type { LanguageCode } from "../../shared/lib/languages";
import type { BackendRequest } from "../../shared/lib/network";
import { storedAudio } from "../../shared/test/support";
import { useCurrentAudio } from "./useCurrentAudio";

type Pending = {
  request: Omit<BackendRequest, "token">;
  answer(body: unknown): void;
  fail(error: unknown): void;
};

const withAudio = {
  audio: {
    ...storedAudio(),
    playbackUrl: "https://s3.invalid/audio/41.mp3?playback=1",
    playbackExpiresAt: "2026-10-04T13:00:00.000Z",
  },
};
const noAudio = { audio: null };
const outage = new Error("Storage is unavailable.");

// Answers or fails a pending read, then lets what waited on it finish.
async function respond(settle: () => void) {
  await act(async () => {
    settle();
    await new Promise((resolve) => setTimeout(resolve));
  });
}

function fakeCall() {
  const pending: Pending[] = [];
  const call: Call = (request, schema) =>
    new Promise((resolve, reject) =>
      pending.push({
        request,
        answer: (body) => resolve(schema.parse(body)),
        fail: reject,
      }),
    );
  return { pending, call };
}

// Lesson 1 open on its Thai tab, whose first read is left pending.
function openAudio() {
  const { pending, call } = fakeCall();
  const { result } = renderHook(() => useCurrentAudio(call, 1, "th"));
  return { pending, audio: result };
}

test("nothing is read until a Language is selected", () => {
  const { pending, call } = fakeCall();
  const { rerender } = renderHook(
    ({ languageCode }) => useCurrentAudio(call, 1, languageCode),
    { initialProps: { languageCode: null as LanguageCode | null } },
  );
  expect(pending).toHaveLength(0);

  rerender({ languageCode: "th" });
  expect(pending.map(({ request }) => request.path)).toEqual([
    "/api/admin/lessons/1/audio/th",
  ]);
});

test("another Language or a completed upload never shows the last read", async () => {
  const { pending, call } = fakeCall();
  // The Language and audio of each committed render: what the page would show.
  const shown: [LanguageCode, unknown][] = [];
  const { result, rerender } = renderHook(
    ({ languageCode }) => {
      const audio = useCurrentAudio(call, 1, languageCode);
      useLayoutEffect(() => {
        shown.push([languageCode, audio.read.audio]);
      });
      return audio;
    },
    { initialProps: { languageCode: "th" as LanguageCode } },
  );
  await respond(() => pending[0].answer(withAudio));

  rerender({ languageCode: "da" });
  expect(shown.filter(([code, audio]) => code === "da" && audio)).toEqual([]);

  await respond(() => pending[1].answer(noAudio));
  const beforeUpload = shown.length;
  act(() => result.current.uploaded("da"));
  expect(shown.slice(beforeUpload).map(([, audio]) => audio)).not.toContain(
    null,
  );
  expect(result.current.read.loading).toBe(true);
});

test("audio once seen is never forgotten", async () => {
  const { pending, audio } = openAudio();
  await respond(() => pending[0].answer(withAudio));

  act(() => void audio.current.read.reload());
  await respond(() => pending[1].answer(noAudio));
  act(() => void audio.current.read.reload());
  await respond(() => pending[2].fail(outage));

  await expect(audio.current.audioExists("th")).resolves.toBe(true);
  expect(pending).toHaveLength(3);
});

test("a failed read turns 'no audio' into unknown", async () => {
  const { pending, audio } = openAudio();
  await respond(() => pending[0].answer(noAudio));
  await expect(audio.current.audioExists("th")).resolves.toBe(false);
  expect(pending).toHaveLength(1);

  act(() => void audio.current.read.reload());
  await respond(() => pending[1].fail(outage));

  // Unknown, so it asks the backend again.
  const exists = audio.current.audioExists("th");
  expect(pending[2].request.path).toBe("/api/admin/lessons/1/audio/th");
  pending[2].fail(outage);
  await expect(exists).resolves.toBeUndefined();
});

test("a read answered after a completed upload cannot hide the new audio", async () => {
  const { pending, audio } = openAudio();
  act(() => audio.current.uploaded("th"));
  await respond(() => pending[0].answer(noAudio));

  // Only the read that followed the upload is shown.
  expect(audio.current.read.loading).toBe(true);
  act(() => audio.current.textSaved("th"));
  await respond(() => {});
  expect(audio.current.narrationWarnings.th).toEqual({ audioKnown: true });
  expect(pending).toHaveLength(2);
});

test("the warning shows when audio is known or unknown, and not when there is known to be none", async () => {
  const { pending, audio } = openAudio();
  await respond(() => pending[0].answer(withAudio));

  act(() => audio.current.textSaved("th"));
  act(() => audio.current.textSaved("da"));
  act(() => audio.current.textSaved("en"));
  // Thai audio was already seen; the other Languages are checked.
  expect(pending.slice(1).map(({ request }) => request.path)).toEqual([
    "/api/admin/lessons/1/audio/da",
    "/api/admin/lessons/1/audio/en",
  ]);
  await respond(() => pending[1].fail(outage));
  await respond(() => pending[2].answer(noAudio));

  expect(audio.current.narrationWarnings).toEqual({
    th: { audioKnown: true },
    da: { audioKnown: false },
    en: undefined,
  });
});

test("a completed upload clears the warning", async () => {
  const { pending, audio } = openAudio();
  await respond(() => pending[0].answer(withAudio));
  act(() => audio.current.textSaved("th"));
  await respond(() => {});
  expect(audio.current.narrationWarnings.th).toEqual({ audioKnown: true });

  act(() => audio.current.uploaded("th"));

  expect(audio.current.narrationWarnings.th).toBeUndefined();
});

test("each Language keeps its own warning", async () => {
  const { pending, audio } = openAudio();
  await respond(() => pending[0].fail(outage));
  act(() => audio.current.textSaved("th"));
  act(() => audio.current.textSaved("da"));

  // The Danish check finishes first, and the Thai one cannot tell.
  await respond(() => pending[2].answer(withAudio));
  await respond(() => pending[1].fail(outage));
  expect(audio.current.narrationWarnings).toEqual({
    th: { audioKnown: false },
    da: { audioKnown: true },
  });

  act(() => audio.current.uploaded("da"));
  expect(audio.current.narrationWarnings).toEqual({
    th: { audioKnown: false },
    da: undefined,
  });
});
