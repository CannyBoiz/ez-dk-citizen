import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { main } from "./narrate.mjs";

const key = "test-only-elevenlabs-key";
const lesson = "# ชื่อบทเรียน\n\nกฎหมาย (Grundloven)\n\n> [!TIP]\n> จำไว้\n";
// The narration script "Copy as plain text" gives for that lesson, without its Title.
const script = "กฎหมาย (Grundloven)\n\nเคล็ดลับ: จำไว้";
// 1.5 MiB, so its printed size has a digit after the point.
const mp3 = Buffer.alloc(3 * 2 ** 19, 0xff);

// A temporary folder holding one Lesson Text file.
async function lessonFile(content = lesson, name = "lesson.th.md") {
  const folder = await mkdtemp(path.join(tmpdir(), "narrate-"));
  const file = path.join(folder, name);
  await writeFile(file, content);
  return { folder, file };
}

// Answers exactly one request with the given response; a second request fails the test.
function fakeFetch(response) {
  const requests = [];
  const fetch = async (url, init) => {
    assert.equal(requests.length, 0, "only one request is expected");
    requests.push({ url, init });
    return response;
  };
  return { fetch, requests };
}

function noFetch() {
  assert.fail("no request is expected");
}

// Runs main with captured output, the key set unless env says otherwise.
async function narrate(args, { env = { ELEVENLABS_API_KEY: key }, fetch }) {
  const output = [];
  const code = await main(args, {
    env,
    fetch,
    log: (line) => output.push(line),
    error: (line) => output.push(line),
  });
  return { code, output: output.join("\n") };
}

test("sends the narration script without the Title to ElevenLabs", async () => {
  const { file } = await lessonFile();
  const { fetch, requests } = fakeFetch(new Response(mp3));

  await narrate([file, "th"], { fetch });

  const [{ url, init }] = requests;
  assert.equal(
    url,
    "https://api.elevenlabs.io/v1/text-to-speech/gbZNaSxK771GgOTJIKRB?output_format=mp3_44100_128",
  );
  assert.equal(init.method, "POST");
  assert.equal(init.headers["xi-api-key"], key);
  assert.deepEqual(JSON.parse(init.body), {
    text: script,
    model_id: "eleven_v4",
    language_code: "th",
  });
});

test("writes the MP3 next to the .md file and prints its path and size", async () => {
  const { folder, file } = await lessonFile();

  const { code, output } = await narrate([file, "th"], {
    fetch: fakeFetch(new Response(mp3)).fetch,
  });

  const written = path.join(folder, "lesson.th.mp3");
  assert.equal(code, 0);
  assert.deepEqual(await readFile(written), mp3);
  assert.match(output, new RegExp(`${RegExp.escape(written)}.*1\\.5 MiB`));
});

test("on a failed response, prints the status and ElevenLabs' error and writes no file", async () => {
  const { folder, file } = await lessonFile();
  const body =
    '{"detail":{"status":"quota_exceeded","message":"No credits left"}}';

  const { code, output } = await narrate([file, "th"], {
    fetch: fakeFetch(new Response(body, { status: 401 })).fetch,
  });

  assert.notEqual(code, 0);
  assert.match(output, /401/);
  assert.match(output, /No credits left/);
  assert.doesNotMatch(output, new RegExp(key));
  assert.deepEqual(await readdir(folder), ["lesson.th.md"]);
});

test("refuses a narration script over eleven_v4's limit, saying by how much, without a request", async () => {
  const { folder, file } = await lessonFile(
    `# Long\n\n${"a".repeat(100_042)}\n`,
  );

  const { code, output } = await narrate([file, "th"], { fetch: noFetch });

  assert.notEqual(code, 0);
  assert.match(output, /100,042 characters/);
  assert.match(output, /42 over/);
  assert.deepEqual(await readdir(folder), ["lesson.th.md"]);
});

test("without ELEVENLABS_API_KEY, says where to set it and makes no request", async () => {
  const { folder, file } = await lessonFile();

  const { code, output } = await narrate([file, "th"], {
    env: {},
    fetch: noFetch,
  });

  assert.notEqual(code, 0);
  assert.match(output, /ELEVENLABS_API_KEY is not set.*\.env/);
  assert.deepEqual(await readdir(folder), ["lesson.th.md"]);
});

test("refuses a Language other than da, en or th, without a request", async () => {
  const { file } = await lessonFile();

  const { code, output } = await narrate([file, "sv"], { fetch: noFetch });

  assert.notEqual(code, 0);
  assert.match(output, /da, en, th/);
});

test("strips the Title of a file that starts with a byte order mark, as Load .md file does", async () => {
  const { file } = await lessonFile(`﻿${lesson}`);
  const { fetch, requests } = fakeFetch(new Response(mp3));

  await narrate([file, "th"], { fetch });

  assert.equal(JSON.parse(requests[0].init.body).text, script);
});
