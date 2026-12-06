// Showing and playing the current Lesson Audio for the selected Language, and the narration
// warning that depends on knowing it (ticket 08).
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { App } from "../../../app/App";
import {
  chapterForm,
  connect,
  fakeBackend,
  hold,
  lessonDetail,
  noClipboard,
  openLesson,
  settle,
  storageOutage,
  storedAudio,
  tab,
  textForm,
  thaiText,
  type,
  validToken,
} from "../../../shared/test/support";

function audioPanel() {
  return screen.getByRole("region", { name: "Current audio" });
}

function player() {
  return within(audioPanel()).getByLabelText(
    "Current audio player",
  ) as HTMLAudioElement;
}

function audioRequests(backend: ReturnType<typeof fakeBackend>) {
  return backend.requests
    .filter((request) => request.path.includes("/audio/"))
    .map((request) => request.path);
}

// The narration warning in the selected Language's tab, if shown.
function narrationWarning() {
  return within(screen.getByRole("tabpanel")).queryByRole("status");
}

function findNarrationWarning() {
  return within(screen.getByRole("tabpanel")).findByRole("status");
}

async function open(backend: ReturnType<typeof fakeBackend>) {
  render(<App network={backend.network} clipboard={noClipboard} />);
  await connect(validToken);
  await openLesson();
}

test.each(["DRAFT", "PUBLISHED", "ARCHIVED"] as const)(
  "a %s Lesson shows the current audio of the selected Language with a native player",
  async (status) => {
    const backend = fakeBackend(
      [lessonDetail(1, { status, lessonTexts: [thaiText] })],
      {
        audio: {
          "1:th": storedAudio({
            audioVersion: 2,
            originalFilename: "chapter-1-th.mp3",
          }),
        },
      },
    );
    await open(backend);

    await within(audioPanel()).findByText(
      "Audio version 2 · chapter-1-th.mp3 · 3.0 MiB",
    );
    expect(player().controls).toBe(true);
    expect(player().getAttribute("src")).toBe(
      "https://s3.invalid/audio/41.mp3?playback=1",
    );
    expect(audioRequests(backend)).toEqual(["/api/admin/lessons/1/audio/th"]);

    fireEvent.click(tab("da"));
    await within(audioPanel()).findByText("No audio yet for this Language.");
    expect(
      within(audioPanel()).queryByLabelText("Current audio player"),
    ).toBeNull();
    expect(audioRequests(backend)).toEqual([
      "/api/admin/lessons/1/audio/th",
      "/api/admin/lessons/1/audio/da",
    ]);
  },
);

test("the audio panel reads only once the Lesson is open, so Retry after an outage shows the audio", async () => {
  let outage = true;
  const backend = fakeBackend([lessonDetail(1, { lessonTexts: [thaiText] })], {
    audio: { "1:th": storedAudio() },
    override: (request) =>
      outage &&
      (request.path === "/api/admin/lessons/1" ||
        request.path.includes("/audio/"))
        ? storageOutage("req-503-lesson")
        : undefined,
  });
  render(<App network={backend.network} clipboard={noClipboard} />);
  await connect(validToken);
  fireEvent.click(
    await screen.findByRole("button", { name: /^Open Chapter 1\b/ }),
  );
  const retry = await screen.findByRole("button", { name: "Retry" });
  expect(audioRequests(backend)).toEqual([]);

  outage = false;
  fireEvent.click(retry);
  await screen.findByLabelText("Current audio player");
  expect(audioRequests(backend)).toEqual(["/api/admin/lessons/1/audio/th"]);
});

test("an audio load error stays in the audio panel, keeps unsaved edits, and Reload audio recovers", async () => {
  let outage = true;
  const backend = fakeBackend([lessonDetail(1, { lessonTexts: [thaiText] })], {
    audio: { "1:th": storedAudio() },
    override: (request) =>
      request.path.includes("/audio/") && outage
        ? storageOutage("req-503-audio")
        : undefined,
  });
  await open(backend);
  type("Chapter", "7", chapterForm());

  const alert = await within(audioPanel()).findByRole("alert");
  expect(alert.textContent).toContain("Storage is unavailable.");
  expect(alert.textContent).toContain("req-503-audio");
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  expect(within(chapterForm()).getByLabelText("Chapter")).toHaveProperty(
    "value",
    "7",
  );

  outage = false;
  fireEvent.click(
    within(audioPanel()).getByRole("button", { name: "Reload audio" }),
  );
  await within(audioPanel()).findByLabelText("Current audio player");
  expect(within(audioPanel()).queryByRole("alert")).toBeNull();
  expect(within(chapterForm()).getByLabelText("Chapter")).toHaveProperty(
    "value",
    "7",
  );
});

test("a playback failure is reported in the audio panel and Reload audio fetches a fresh Playback URL", async () => {
  const backend = fakeBackend([lessonDetail(1, { lessonTexts: [thaiText] })], {
    audio: { "1:th": storedAudio() },
  });
  await open(backend);
  await within(audioPanel()).findByLabelText("Current audio player");
  const expired = player().getAttribute("src");

  fireEvent.error(player());
  expect(
    (await within(audioPanel()).findByRole("alert")).textContent,
  ).toContain("Reload audio");

  fireEvent.click(
    within(audioPanel()).getByRole("button", { name: "Reload audio" }),
  );
  await waitFor(() => expect(player().getAttribute("src")).not.toBe(expired));
  expect(player().getAttribute("src")).toBe(
    "https://s3.invalid/audio/41.mp3?playback=2",
  );
  expect(within(audioPanel()).queryByRole("alert")).toBeNull();
});

test("Playback URLs are never refreshed in the background", async () => {
  const backend = fakeBackend([lessonDetail(1, { lessonTexts: [thaiText] })], {
    audio: { "1:th": storedAudio() },
  });
  await open(backend);
  await within(audioPanel()).findByLabelText("Current audio player");
  const sent = backend.requests.length;

  vi.useFakeTimers();
  try {
    await act(async () => vi.advanceTimersByTime(3 * 60 * 60 * 1000));
  } finally {
    vi.useRealTimers();
  }
  expect(backend.requests.length).toBe(sent);
});

test("saving Lesson Text in a Language with current audio warns that the narration may not match", async () => {
  const backend = fakeBackend([lessonDetail(1, { lessonTexts: [thaiText] })], {
    audio: { "1:th": storedAudio({ audioVersion: 3 }) },
  });
  await open(backend);
  await within(audioPanel()).findByText(/^Audio version 3/);
  const audioReads = audioRequests(backend).length;

  // A Save that sends only the chapter changes no text, so it warns of nothing.
  type("Chapter", "2", chapterForm());
  fireEvent.click(within(textForm()).getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(within(chapterForm()).getByText("Saved")).toBeTruthy(),
  );
  await settle();
  expect(narrationWarning()).toBeNull();

  type("Content", "เนื้อหาใหม่", textForm());
  fireEvent.click(within(textForm()).getByRole("button", { name: "Save" }));

  expect((await findNarrationWarning()).textContent).toContain(
    "The current th audio may no longer match it",
  );
  expect(within(audioPanel()).getByText(/^Audio version 3/)).toBeTruthy();
  expect(audioRequests(backend).length).toBe(audioReads);

  fireEvent.click(tab("da"));
  await within(audioPanel()).findByText("No audio yet for this Language.");
  type("Title", "Kapitel 1", textForm());
  type("Content", "Indhold", textForm());
  fireEvent.click(within(textForm()).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(tab("da").textContent).toBe("da: Saved"));
  expect(narrationWarning()).toBeNull();
});

test("checking for audio after a save never holds the saved form", async () => {
  let outage = true;
  const backend = fakeBackend([lessonDetail(1, { lessonTexts: [thaiText] })], {
    audio: { "1:th": storedAudio() },
    override: (request) =>
      request.path.includes("/audio/") && outage
        ? storageOutage("req-503-audio")
        : undefined,
  });
  await open(backend);
  await within(audioPanel()).findByRole("alert");
  outage = false;
  const releaseCheck = hold(
    backend.network,
    (request) => request.path.includes("/audio/"),
    "response",
  );

  type("Content", "เนื้อหาใหม่", textForm());
  fireEvent.click(within(textForm()).getByRole("button", { name: "Save" }));
  await waitFor(() => expect(tab("th").textContent).toBe("th: Saved"));
  await waitFor(() =>
    expect(within(textForm()).getByLabelText("Content")).toHaveProperty(
      "readOnly",
      false,
    ),
  );
  expect(
    within(textForm()).getByRole("button", { name: "Save" }),
  ).toHaveProperty("disabled", false);
  expect(narrationWarning()).toBeNull();

  releaseCheck();
  expect((await findNarrationWarning()).textContent).toContain(
    "The current th audio may no longer match it",
  );
});
