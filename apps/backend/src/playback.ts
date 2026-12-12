import type { Context } from "hono";

import { logStorageFailure, storageFailureProblem } from "./errors/storage.ts";
import type { RequestIdEnvironment } from "./middleware/request-id.ts";
import type { Storage } from "./storage.ts";

// Signs a fresh Playback URL for current Lesson Audio. On failure it logs without secrets
// and returns the storage problem response for the route to send.
export async function authorizePlayback(
  c: Context<RequestIdEnvironment>,
  storage: Storage,
  audio: { mediaAssetId: number; objectKey: string },
): Promise<{ playbackUrl: string; playbackExpiresAt: string } | Response> {
  try {
    const { playbackUrl, expiresAt } =
      await storage.createPlaybackAuthorization(audio.objectKey);
    return { playbackUrl, playbackExpiresAt: expiresAt };
  } catch (error) {
    logStorageFailure(
      c.get("requestId"),
      "playback",
      audio.mediaAssetId,
      error,
    );
    return storageFailureProblem(c, error, false);
  }
}
