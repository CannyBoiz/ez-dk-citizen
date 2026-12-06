// The Lesson editor's ordering rules, at the hook: Lesson answers arrive in whatever order the
// test gives them.
import type { LessonDetail } from "@ez-dk-citizen/api-contracts";
import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";

import type { Call } from "../../shared/lib/backend";
import type { BackendRequest } from "../../shared/lib/network";
import {
  cited,
  guideSource as guide,
  lawSource as law,
  lessonDetail,
} from "../../shared/test/support";
import { sourceForm, useLessonEditor } from "./useLessonEditor";

type Pending = {
  request: Omit<BackendRequest, "token">;
  answer(body: unknown): void;
  fail(error: unknown): void;
};

// Minutes after the Lesson was created, as the backend moves updatedAt on each change.
const at = (minute: number) =>
  `2026-10-11T12:${String(minute).padStart(2, "0")}:00.000Z`;

// Gives a call its answer, or its failure, and lets the command that made it finish.
async function settle(call: Pending, body: unknown, failed = false) {
  await act(async () => {
    if (failed) call.fail(body);
    else call.answer(body);
    await new Promise((resolve) => setTimeout(resolve));
  });
}

async function openEditor(lesson: LessonDetail) {
  const pending: Pending[] = [];
  const call: Call = (request, schema) =>
    new Promise((resolve, reject) =>
      pending.push({
        request,
        answer: (body) => resolve(schema.parse(body)),
        fail: reject,
      }),
    );
  const { result } = renderHook(() => useLessonEditor(call, lesson.id));
  await settle(pending[0], lesson);
  return { pending, editor: result };
}

test("an older Lesson answer never replaces a newer one", async () => {
  const { pending, editor } = await openEditor(
    lessonDetail(1, { updatedAt: at(0) }),
  );
  act(() => editor.current.edit("chapter", { chapter: "2" }));
  act(() => void editor.current.saveTab("th", editor.current.value("th")));
  act(() => void editor.current.archive());

  await settle(
    pending[2],
    lessonDetail(1, { status: "ARCHIVED", updatedAt: at(2) }),
  );
  await settle(pending[1], lessonDetail(1, { chapter: 2, updatedAt: at(1) }));

  expect(editor.current.lesson).toMatchObject({
    status: "ARCHIVED",
    chapter: 1,
  });
});

test("edits made during a save stay unsaved", async () => {
  const { pending, editor } = await openEditor(
    lessonDetail(1, { updatedAt: at(0) }),
  );
  const submitted = { title: "บทที่ 2", content: "เนื้อหา" };
  const later = { ...submitted, content: "เนื้อหาใหม่" };
  act(() => editor.current.edit("chapter", { chapter: "2" }));
  act(() => editor.current.edit("th", submitted));
  act(() => void editor.current.saveTab("th", submitted));
  act(() => editor.current.edit("th", later));

  await settle(
    pending[1],
    lessonDetail(1, {
      chapter: 2,
      updatedAt: at(1),
      lessonTexts: [{ languageCode: "th", ...submitted }],
    }),
  );

  expect(pending[1].request.body).toEqual({
    chapter: 2,
    text: { languageCode: "th", ...submitted },
  });
  expect(editor.current.isDirty("chapter")).toBe(false);
  expect(editor.current.isDirty("th")).toBe(true);
  expect(editor.current.value("th")).toEqual(later);
});

test("detach drops its form's edits", async () => {
  const { pending, editor } = await openEditor(
    lessonDetail(1, {
      updatedAt: at(0),
      lessonSources: [cited(law), cited(guide)],
    }),
  );
  const references = { pageFrom: "7", pageTo: "", sectionReference: "" };
  act(() => editor.current.edit(sourceForm(law.id), references));
  act(() => editor.current.edit(sourceForm(guide.id), references));
  act(() => editor.current.detach(law.id));
  await settle(pending[1], undefined);

  expect(editor.current.lesson?.lessonSources.map(({ id }) => id)).toEqual([
    guide.id,
  ]);
  expect(editor.current.isDirty(sourceForm(law.id))).toBe(false);
  expect(editor.current.isDirty(sourceForm(guide.id))).toBe(true);

  // Attached again, it shows what the backend holds, not the dropped edit.
  act(() => void editor.current.attach(law.id));
  await settle(
    pending[2],
    lessonDetail(1, {
      updatedAt: at(1),
      lessonSources: [cited(law), cited(guide)],
    }),
  );
  expect(editor.current.value(sourceForm(law.id))).toEqual({
    pageFrom: "",
    pageTo: "",
    sectionReference: "",
  });
});

test("detach and Lesson writes wait for each other", async () => {
  const { pending, editor } = await openEditor(
    lessonDetail(1, { updatedAt: at(0), lessonSources: [cited(law)] }),
  );

  // Detach waits while any Lesson write is unanswered, failed ones included.
  act(() => void editor.current.attach(guide.id));
  act(() => void editor.current.publish(null).catch(() => {}));
  expect(editor.current.writing).toBe(true);
  await settle(
    pending[1],
    lessonDetail(1, {
      updatedAt: at(1),
      lessonSources: [cited(law), cited(guide)],
    }),
  );
  expect(editor.current.writing).toBe(true);
  await settle(pending[2], new Error("refused"), true);
  expect(editor.current.writing).toBe(false);

  // Lesson writes wait while a detach is unanswered.
  act(() => editor.current.detach(law.id));
  expect(editor.current.detaching).toBe(law.id);
  await settle(pending[3], undefined);
  expect(editor.current.detaching).toBeNull();
});
