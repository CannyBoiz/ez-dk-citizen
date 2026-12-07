// The current Lesson Audio of one Language, as useCurrentAudio read it, played straight from
// storage. Errors stay in this panel. Playback URLs are refreshed only by Reload audio, never
// in the background.
import type { AdminLessonAudio } from "@ez-dk-citizen/api-contracts";
import { useState } from "react";

import { ErrorMessage } from "../../../shared/components/ErrorMessage";
import type { LanguageCode } from "../../../shared/lib/languages";
import { formatSize } from "../utils/formatSize";

export function CurrentAudio({
  languageCode,
  audio,
  loading,
  error,
  reload,
}: {
  languageCode: LanguageCode;
  // null when the Language has no current audio; undefined until its first read settles.
  audio: AdminLessonAudio | null | undefined;
  loading: boolean;
  error: unknown;
  reload: () => void;
}) {
  // The audio that failed to play. Every read answers with new audio, which clears the alert;
  // so does Reload audio, even when its read fails.
  const [failed, setFailed] = useState<AdminLessonAudio>();
  const playbackFailed = audio != null && audio === failed;

  return (
    <section className="card" aria-label="Current audio">
      <h4>Current audio ({languageCode})</h4>
      {loading && <p>Loading audio…</p>}
      {audio === null && <p>No audio yet for this Language.</p>}
      {audio && (
        <>
          <p>
            Audio version {audio.audioVersion} · {audio.originalFilename} ·{" "}
            {formatSize(audio.sizeBytes)}
          </p>
          {/* Narration of the Lesson Text, which is its transcript. */}
          {/* biome-ignore lint/a11y/useMediaCaption: transcript */}
          <audio
            controls
            preload="none"
            src={audio.playbackUrl}
            aria-label="Current audio player"
            onError={() => setFailed(audio)}
          />
        </>
      )}
      {playbackFailed && (
        <p role="alert">
          The audio could not be played. Its Playback URL may have expired; use
          Reload audio.
        </p>
      )}
      {error !== null && <ErrorMessage error={error} />}
      <button
        type="button"
        onClick={() => {
          setFailed(undefined);
          reload();
        }}
      >
        Reload audio
      </button>
    </section>
  );
}
