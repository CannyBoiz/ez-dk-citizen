// Narrates a Lesson Text .md file into an MP3 through the ElevenLabs API, for the admin to upload in
// the Admin as usual (docs/product/poc-context.md, section 20). Run it as
// `pnpm narrate <file.md> <language>`.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// shortcut: imports the package's source, which Node runs as it is, so the script needs no build
// first; import @ez-dk-citizen/lesson-text once a second script needs the package.
import {
  narrationScript,
  noteLabels,
  splitTitle,
} from "../packages/lesson-text/src/markdown.ts";

const voiceId = "gbZNaSxK771GgOTJIKRB";
// eleven_v4 is one of the models that narrate Thai.
const modelId = "eleven_v4";
// eleven_v4's characters per request. A longer script is refused, never split or cut, so the admin
// never uploads a narration that stops short.
const maxCharacters = 100_000;

export async function main(
  [file, language],
  {
    env = process.env,
    fetch = globalThis.fetch,
    log = console.log,
    error = console.error,
  } = {},
) {
  // noteLabels has one entry per Language. A missing argument is refused here too.
  const languages = Object.keys(noteLabels);
  if (!languages.includes(language)) {
    error(
      `Usage: pnpm narrate <file.md> <language>, where the Language is one of ${languages.join(", ")}.`,
    );
    return 1;
  }
  const key = env.ELEVENLABS_API_KEY;
  if (!key) {
    error(
      "ELEVENLABS_API_KEY is not set. Put it in the root .env, which `just export-secret` restores.",
    );
    return 1;
  }
  // Decoded as Load .md file's Blob.text() decodes it, which drops a byte order mark, so both strip
  // the same Title.
  const { content } = splitTitle(
    new TextDecoder().decode(await readFile(file)),
  );
  const script = narrationScript(content, language);
  // UTF-16 units, which count a character outside the BMP twice, so the count never falls short.
  if (script.length > maxCharacters) {
    error(
      `The narration script is ${script.length.toLocaleString("en")} characters, ${(script.length - maxCharacters).toLocaleString("en")} over ${modelId}'s limit of ${maxCharacters.toLocaleString("en")}. Shorten the Lesson Text; it is never split or cut.`,
    );
    return 1;
  }
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        text: script,
        model_id: modelId,
        language_code: language,
      }),
    },
  );
  if (!response.ok) {
    error(
      `ElevenLabs refused with ${response.status} ${response.statusText}; no MP3 was written.\n${await response.text()}`,
    );
    return 1;
  }
  const audio = Buffer.from(await response.arrayBuffer());
  const { dir, name } = path.parse(file);
  const mp3File = path.join(dir, `${name}.mp3`);
  await writeFile(mp3File, audio);
  // In MiB, as the Admin states its 50 MiB upload limit.
  log(`Wrote ${mp3File} (${(audio.length / 2 ** 20).toFixed(1)} MiB)`);
  return 0;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
