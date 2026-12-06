// The Lesson editor's state and every Lesson command: the Lesson as last known, each form's
// values and dirty state, and the writes that change the Lesson. Every Lesson write is counted
// while in flight and answers with the whole Lesson, which replaces the one shown only if it
// is not older; a detach answers with nothing to order, so it never overlaps them.
import {
  type ChangeKind,
  type LessonDetail,
  lessonDetailSchema,
  type PatchLessonRequest,
  type SourceResponse,
} from "@ez-dk-citizen/api-contracts";
import { useEffect, useState } from "react";

import type { Values } from "../../shared/components/EditForm";
import type { Call } from "../../shared/lib/backend";
import { type LanguageCode, languageCodes } from "../../shared/lib/languages";
import type { BackendRequest } from "../../shared/lib/network";
import { useAction } from "../../shared/lib/useAction";
import { hasLessonText } from "./utils/lessonTexts";
import {
  noReferences,
  toReferenceRequest,
  toReferenceValues,
} from "./utils/references";

// Each Lesson Source's reference form is keyed by its Source ID.
export type Form = "chapter" | LanguageCode | `source:${number}`;
export const sourceForm = (sourceId: number): Form => `source:${sourceId}`;

const isBlank = (text: Values) => !text.title?.trim() && !text.content?.trim();

export function useLessonEditor(call: Call, lessonId: number) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Unsaved edits per form; a form without an entry shows what the backend holds.
  const [edits, setEdits] = useState<Partial<Record<Form, Values>>>({});
  // Lesson writes in flight: Detach waits for these, and they wait for a detach.
  const [writes, setWrites] = useState(0);
  const detaching = useAction<number>();
  const path = `/api/admin/lessons/${lessonId}`;

  // Responses can arrive out of order, and the backend moves updatedAt forward on every change,
  // so a Lesson older than the one shown (say, a save answered after Archive) never replaces it.
  function applyLesson(next: LessonDetail) {
    setLesson((current) =>
      current && Date.parse(next.updatedAt) < Date.parse(current.updatedAt)
        ? current
        : next,
    );
  }

  // `call` for a Lesson change, counted in `writes`.
  async function writeCall<T>(
    request: Omit<BackendRequest, "token">,
    schema: { parse(value: unknown): T },
  ) {
    setWrites((count) => count + 1);
    try {
      return await call(request, schema);
    } finally {
      setWrites((count) => count - 1);
    }
  }

  async function load() {
    setError(null);
    try {
      applyLesson(await call({ method: "GET", path }, lessonDetailSchema));
    } catch (caught) {
      setError(caught);
    }
  }

  // Loads once on mount: Lessons open only from the catalogue, so each mounts afresh.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount only
  useEffect(() => void load(), []);

  const saved: Partial<Record<Form, Values>> = lesson
    ? {
        chapter: { chapter: String(lesson.chapter) },
        ...Object.fromEntries(
          languageCodes.map((code) => {
            const text = lesson.lessonTexts.find(
              (candidate) => candidate.languageCode === code,
            );
            return [
              code,
              { title: text?.title ?? "", content: text?.content ?? "" },
            ];
          }),
        ),
        ...Object.fromEntries(
          lesson.lessonSources.map((source) => [
            sourceForm(source.id),
            toReferenceValues(source),
          ]),
        ),
      }
    : {};
  const value = (form: Form) => edits[form] ?? saved[form] ?? {};
  const isDirty = (form: Form) =>
    Object.entries(edits[form] ?? {}).some(
      ([field, edited]) => edited !== saved[form]?.[field],
    );
  const chapterEdit = isDirty("chapter") ? edits.chapter : undefined;

  // Saves the submitted edits of one or more forms in one request.
  async function save(
    submitted: Partial<Record<Form, Values>>,
    request: Omit<BackendRequest, "token">,
  ) {
    applyLesson(await writeCall(request, lessonDetailSchema));
    // Edits made while the save was in flight stay unsaved.
    setEdits((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([form, edit]) => edit !== submitted[form as Form],
        ),
      ),
    );
  }

  // One Lesson command: the dirty chapter, if any, with this Language's Lesson Text, if dirty
  // and not entirely blank. Either both are saved or neither. Returns the Language whose
  // Lesson Text it saved, if any.
  async function saveTab(code: LanguageCode, submitted: Values) {
    const { title = "", content = "" } = submitted;
    const text =
      isDirty(code) && !isBlank(submitted)
        ? { languageCode: code, title, content }
        : undefined;
    if (!chapterEdit && !text) return;
    await save(
      { chapter: chapterEdit, [code]: text && submitted },
      {
        method: "PATCH",
        path,
        body: {
          ...(chapterEdit && { chapter: Number(chapterEdit.chapter) }),
          ...(text && { text }),
        } satisfies PatchLessonRequest,
      },
    );
    return text && code;
  }

  // A Language with no Lesson Text and blank fields has no text to send, so its tab may save
  // the chapter alone. A cleared Lesson Text is still checked, as it cannot be saved blank.
  const textOptional = (code: LanguageCode) =>
    chapterEdit !== undefined &&
    lesson !== null &&
    !hasLessonText(lesson, code) &&
    isBlank(value(code));

  function saveReferences(sourceId: number, submitted: Values) {
    return save(
      { [sourceForm(sourceId)]: submitted },
      {
        method: "PUT",
        path: `${path}/sources/${sourceId}`,
        body: toReferenceRequest(submitted),
      },
    );
  }

  async function attach(sourceId: number) {
    applyLesson(
      await writeCall(
        {
          method: "PUT",
          path: `${path}/sources/${sourceId}`,
          body: noReferences,
        },
        lessonDetailSchema,
      ),
    );
  }

  function detach(sourceId: number) {
    const form = sourceForm(sourceId);
    void detaching.run(sourceId, async () => {
      await call(
        { method: "DELETE", path: `${path}/sources/${sourceId}` },
        { parse: () => undefined },
      );
      setEdits(({ [form]: _, ...rest }) => rest);
      setLesson(
        (current) =>
          current && {
            ...current,
            lessonSources: current.lessonSources.filter(
              (source) => source.id !== sourceId,
            ),
          },
      );
    });
  }

  // A correction leaves the Lesson's updatedAt alone, so it bypasses applyLesson.
  // ponytail: a Lesson write answered with the old URL after this can still overwrite it
  // until reload; order by a Source version if that ever matters.
  function correctSource(corrected: SourceResponse) {
    setLesson(
      (current) =>
        current && {
          ...current,
          lessonSources: current.lessonSources.map((cited) =>
            cited.id === corrected.id ? { ...cited, ...corrected } : cited,
          ),
        },
    );
  }

  // The backend gives the version. A kind is sent only when the chapter already has one.
  async function publish(
    changeKind: ChangeKind | null,
    replacesLessonId?: number,
  ) {
    applyLesson(
      await writeCall(
        {
          method: "PATCH",
          path,
          body: {
            status: "PUBLISHED",
            ...(changeKind && { changeKind }),
            ...(replacesLessonId !== undefined && { replacesLessonId }),
          } satisfies PatchLessonRequest,
        },
        lessonDetailSchema,
      ),
    );
  }

  async function archive() {
    applyLesson(
      await writeCall(
        {
          method: "PATCH",
          path,
          body: { status: "ARCHIVED" } satisfies PatchLessonRequest,
        },
        lessonDetailSchema,
      ),
    );
  }

  async function deleteDraft() {
    await writeCall({ method: "DELETE", path }, { parse: () => undefined });
  }

  return {
    lesson,
    error,
    load,
    value,
    edit: (form: Form, values: Values) =>
      setEdits((current) => ({ ...current, [form]: values })),
    isDirty,
    textOptional,
    writing: writes > 0,
    // The Source being detached, and the last detach that failed.
    detaching: detaching.pending,
    detachFailure: detaching.failure,
    saveTab,
    saveReferences,
    attach,
    detach,
    correctSource,
    publish,
    archive,
    deleteDraft,
  };
}
