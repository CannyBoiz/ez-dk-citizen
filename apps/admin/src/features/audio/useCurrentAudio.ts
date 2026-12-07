// What the Admin knows about one open Lesson's current Lesson Audio: the selected Language's
// read, with a fresh Playback URL on every read, and whether each Language has current audio,
// which drives the narration warnings. The only code that reads current audio from the backend.
import {
  type AdminLessonAudio,
  adminLessonAudioResponseSchema,
} from "@ez-dk-citizen/api-contracts";
import { useEffect, useRef, useState } from "react";

import type { Call } from "../../shared/lib/backend";
import type { LanguageCode } from "../../shared/lib/languages";

export function useCurrentAudio(
  call: Call,
  lessonId: number,
  // The selected Language; null while there is none, such as before the Lesson is open.
  languageCode: LanguageCode | null,
) {
  // undefined until the selected Language's first read settles; null when it has no current audio.
  const [audio, setAudio] = useState<AdminLessonAudio | null>();
  const [error, setError] = useState<unknown>(null);
  // Bumped after a completed upload, so the selected Language is read afresh.
  const [completedUploads, setCompletedUploads] = useState(0);
  // Another Language or a completed upload drops the last read in the same render, so it is
  // never shown, not even for a frame.
  const readFor = `${languageCode}:${completedUploads}`;
  const [shownFor, setShownFor] = useState(readFor);
  if (shownFor !== readFor) {
    setShownFor(readFor);
    setAudio(undefined);
    setError(null);
  }
  // Counts reads of the selected Language, so only the latest one is shown.
  const reads = useRef(0);
  // Whether each Language has current audio, as far as is known. A ref, so checks that finish
  // late read what is known by then.
  const hasAudio = useRef<Partial<Record<LanguageCode, boolean>>>({});
  // Per Language, shown after saving a Lesson Text whose Language has, or may have, current audio.
  const [narrationWarnings, setNarrationWarnings] = useState<
    Partial<Record<LanguageCode, { audioKnown: boolean }>>
  >({});

  // Audio once seen is never forgotten, because the Admin cannot delete audio; a failed read
  // (undefined) only turns a remembered "no audio" into unknown.
  function learn(code: LanguageCode, exists: boolean | undefined) {
    hasAudio.current[code] = hasAudio.current[code] || exists;
  }

  // Every read, even one no longer shown, tells what is known about its Language.
  async function read(code: LanguageCode) {
    try {
      const { audio: current } = await call(
        {
          method: "GET",
          path: `/api/admin/lessons/${lessonId}/audio/${code}`,
        },
        adminLessonAudioResponseSchema,
      );
      learn(code, current !== null);
      return current;
    } catch (caught) {
      learn(code, undefined);
      throw caught;
    }
  }

  async function reload() {
    if (languageCode === null) return;
    const latest = ++reads.current;
    setError(null);
    try {
      const current = await read(languageCode);
      if (latest === reads.current) setAudio(current);
    } catch (caught) {
      if (latest === reads.current) setError(caught);
    }
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: reads afresh for another Language or a new upload
  useEffect(() => void reload(), [languageCode, completedUploads]);

  // What is already known, or else a fresh read; undefined when it cannot be told.
  async function audioExists(code: LanguageCode) {
    if (hasAudio.current[code] === undefined) await read(code).catch(() => {});
    return hasAudio.current[code];
  }

  // After a Lesson Text is saved: the audio stays current, and the admin decides whether to
  // replace it. The check never holds the save.
  function textSaved(code: LanguageCode) {
    void audioExists(code).then((exists) =>
      setNarrationWarnings((current) => ({
        ...current,
        [code]: exists === false ? undefined : { audioKnown: exists === true },
      })),
    );
  }

  // Completion made the upload's rendition current, whatever the next read reports, and it was
  // made for the text as it is now.
  function uploaded(code: LanguageCode) {
    learn(code, true);
    setNarrationWarnings((current) => ({ ...current, [code]: undefined }));
    setCompletedUploads((count) => count + 1);
  }

  return {
    // The selected Language's read.
    read: {
      audio,
      loading: audio === undefined && error === null,
      error,
      reload,
    },
    audioExists,
    narrationWarnings,
    textSaved,
    uploaded,
  };
}
