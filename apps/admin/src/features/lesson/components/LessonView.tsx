// The Lesson editor: the Draft's chapter and per-Language Lesson Text tabs, where each tab's
// Save sends the chapter with that Language's Lesson Text, and per-Source Lesson Source
// references saved separately, with their unsaved edits reported up for the navigation
// guards; the selected Language's audio; and publication. The Lesson, its forms' values, and
// every Lesson command live in useLessonEditor; this page holds what it only displays.
import { adminLessonAudioResponseSchema } from "@ez-dk-citizen/api-contracts";
import { useEffect, useId, useRef, useState } from "react";

import { ConfirmButton } from "../../../shared/components/ConfirmButton";
import {
  EditForm,
  type Field,
  type FieldErrors,
  fieldProblem,
  type Values,
} from "../../../shared/components/EditForm";
import { ErrorMessage } from "../../../shared/components/ErrorMessage";
import { BackendError, type Call } from "../../../shared/lib/backend";
import type { TextClipboard } from "../../../shared/lib/clipboard";
import {
  type LanguageCode,
  languageCodes,
} from "../../../shared/lib/languages";
import type { Network } from "../../../shared/lib/network";
import { AudioUpload, CurrentAudio, type UploadStatus } from "../../audio";
import { SourceFinder, SourceLabel } from "../../source";
import { type Form, sourceForm, useLessonEditor } from "../useLessonEditor";
import { hasLessonText } from "../utils/lessonTexts";
import { referenceFields, validateReferences } from "../utils/references";
import { statusLabels } from "../utils/statusLabels";
import { lessonLabel } from "../utils/versions";
import { LessonTextPreview } from "./LessonTextPreview";
import { LoadMarkdownFile } from "./LoadMarkdownFile";
import { NewVersion } from "./NewVersion";
import { Publication } from "./Publication";

const chapterField: Field = {
  name: "chapter",
  label: "Chapter",
  kind: "number",
};

export function LessonView({
  call,
  putObject,
  clipboard,
  lessonId,
  onUnsavedChange,
  onUploadChange,
  onDelete,
  onOpen,
  discards,
}: {
  call: Call;
  putObject: Network["putObject"];
  clipboard: TextClipboard;
  lessonId: number;
  // Names the unsaved forms, in page order, for the navigation guards.
  onUnsavedChange: (forms: string[]) => void;
  onUploadChange: (status: UploadStatus) => void;
  // After the Draft is deleted, as there is nothing left to show.
  onDelete: () => void;
  // Opens another Lesson's editor, such as a new version just created from this one.
  onOpen: (lessonId: number) => void;
  // What leaving this editor would discard, as the navigation guards word it; null for nothing.
  discards: string | null;
}) {
  const editor = useLessonEditor(call, lessonId);
  const { lesson, isDirty } = editor;
  const [languageCode, setLanguageCode] = useState<LanguageCode>("th");
  // The chapter's messages from the last tab Save, shown on the chapter field above the tabs.
  const [chapterErrors, setChapterErrors] = useState<FieldErrors>({});
  // The Source finder's unsaved forms, its Edit forms and New Source, count towards unsaved edits too.
  const [finderUnsaved, setFinderUnsaved] = useState<string[]>([]);
  // The upload's status, reported up for the navigation guards. While it is active (Uploading
  // or Finalizing), its Lesson and Language stay locked. Held here as well as in App, like
  // the unsaved forms: this page locks on it, and App warns on it.
  const [upload, setUpload] = useState<UploadStatus>("idle");
  const uploading = upload === "active";
  // Bumped after a completed upload, so the audio panel reads the new current rendition.
  const [audioReads, setAudioReads] = useState(0);
  // Whether each Language has current audio, as far as this page knows; drives the narration
  // warning. A ref, so checks that finish late read what is known by then.
  const hasAudio = useRef<Partial<Record<LanguageCode, boolean>>>({});
  // Per Language, shown after saving a Lesson Text whose Language has, or may have, current audio.
  const [narrationWarnings, setNarrationWarnings] = useState<
    Partial<Record<LanguageCode, { audioKnown: boolean }>>
  >({});
  const tabsId = useId();

  // Audio once seen is never forgotten, because the Admin cannot delete audio; a failed read
  // (undefined) only turns a remembered "no audio" into unknown.
  function learnAudio(code: LanguageCode, exists: boolean | undefined) {
    hasAudio.current[code] = hasAudio.current[code] || exists;
  }

  const unsaved = [
    isDirty("chapter") && "Chapter",
    ...languageCodes.map((code) => isDirty(code) && `Lesson Text (${code})`),
    ...(lesson?.lessonSources ?? []).map(
      (source) =>
        isDirty(sourceForm(source.id)) && `Lesson Source ${source.url}`,
    ),
    ...finderUnsaved,
  ].filter((form) => form !== false);
  const dirty = unsaved.length > 0;
  // A new array every render, so the report reruns on the names, not on the array.
  const unsavedNames = unsaved.join("\n");

  // biome-ignore lint/correctness/useExhaustiveDependencies: reruns when the names change
  useEffect(() => {
    onUnsavedChange(unsaved);
    return () => onUnsavedChange([]);
  }, [unsavedNames, onUnsavedChange]);

  useEffect(() => {
    onUploadChange(upload);
    return () => onUploadChange("idle");
  }, [upload, onUploadChange]);

  if (lesson === null)
    return (
      <section className="lesson">
        {editor.error !== null && (
          <ErrorMessage error={editor.error} onRetry={editor.load} />
        )}
        {editor.error === null && <p>Loading Lesson…</p>}
      </section>
    );

  const readOnly = lesson.status !== "DRAFT";
  const detachingNow = editor.detaching !== null;
  const formProps = (form: Form) => ({
    value: editor.value(form),
    onChange: (value: Values) => editor.edit(form, value),
    readOnly: readOnly || detachingNow,
  });
  const formState = (form: Form, exists: boolean) =>
    isDirty(form) ? "Unsaved" : exists ? "Saved" : "Missing";

  // The chapter's backend message goes on its own field; a saved Lesson Text starts the check
  // behind the narration warning.
  async function saveTab(code: LanguageCode, submitted: Values) {
    const savedLanguage = await editor
      .saveTab(code, submitted)
      .catch((caught: unknown) => {
        const message =
          caught instanceof BackendError
            ? caught.errors?.find((entry) => entry.path[0] === "chapter")
                ?.message
            : undefined;
        setChapterErrors(message ? { chapter: message } : {});
        throw caught;
      });
    if (!savedLanguage) return;
    // The audio stays current; the admin decides whether to replace it. The check runs after
    // the save settles, so it never holds the form.
    void currentAudioExists(savedLanguage).then((exists) =>
      setNarrationWarnings((current) => ({
        ...current,
        [savedLanguage]:
          exists === false ? undefined : { audioKnown: exists === true },
      })),
    );
  }

  // What the audio panel already read, or else a fresh read; undefined when it cannot be told.
  async function currentAudioExists(code: LanguageCode) {
    if (hasAudio.current[code] === undefined) {
      try {
        const { audio } = await call(
          {
            method: "GET",
            path: `/api/admin/lessons/${lessonId}/audio/${code}`,
          },
          adminLessonAudioResponseSchema,
        );
        learnAudio(code, audio !== null);
      } catch {}
    }
    return hasAudio.current[code];
  }

  const textFields = (code: LanguageCode): Field[] => {
    const optional = editor.textOptional(code);
    return [
      { name: "title", label: "Title", kind: "text", optional },
      { name: "content", label: "Content", kind: "textarea", optional },
    ];
  };

  const uploadUnavailable =
    lesson.status === "ARCHIVED"
      ? "Uploads are unavailable for Archived Lessons."
      : !hasLessonText(lesson, languageCode)
        ? `Save the ${languageCode} Lesson Text before uploading audio.`
        : isDirty(languageCode)
          ? `Save the ${languageCode} Lesson Text changes before uploading audio.`
          : undefined;

  return (
    <section className="lesson">
      {editor.error !== null && (
        <ErrorMessage error={editor.error} onRetry={editor.load} />
      )}
      <h2>{lessonLabel(lesson)}</h2>
      <p>
        <span className="badge" data-status={lesson.status}>
          {statusLabels[lesson.status]}
        </span>
      </p>
      {/* An upload in progress keeps this Lesson open, so it holds back the new version too. */}
      {lesson.status !== "DRAFT" && (
        <NewVersion
          call={call}
          lesson={lesson}
          audioExists={currentAudioExists}
          disabled={uploading}
          discards={discards}
          onOpen={onOpen}
        />
      )}
      {/* No Save of its own: each Language tab's Save sends it. */}
      <EditForm
        name="Chapter"
        fields={[chapterField]}
        status={formState("chapter", true)}
        errors={chapterErrors}
        {...formProps("chapter")}
      />
      <h3>Lesson Texts</h3>
      <div role="tablist" aria-label="Lesson Text Language">
        {languageCodes.map((code) => (
          <button
            key={code}
            type="button"
            role="tab"
            id={`${tabsId}-${code}`}
            aria-selected={code === languageCode}
            aria-controls={`${tabsId}-${code}-panel`}
            disabled={uploading}
            onClick={() => setLanguageCode(code)}
          >
            {code}: {formState(code, hasLessonText(lesson, code))}
          </button>
        ))}
      </div>
      {/* Every Language keeps its form mounted, so a save error or in-flight save survives tab switches. */}
      {languageCodes.map((code) => (
        <div
          key={code}
          role="tabpanel"
          id={`${tabsId}-${code}-panel`}
          aria-labelledby={`${tabsId}-${code}`}
          lang={code}
          hidden={code !== languageCode}
        >
          <EditForm
            name="Lesson Text"
            fields={textFields(code)}
            validate={() => {
              // The chapter is checked with the tab's fields and shown on its own field.
              const problem =
                isDirty("chapter") &&
                fieldProblem(chapterField, editor.value("chapter").chapter);
              const problems: FieldErrors = problem ? { chapter: problem } : {};
              setChapterErrors(problems);
              return problems;
            }}
            onSave={(submitted) => saveTab(code, submitted)}
            {...formProps(code)}
          >
            <LoadMarkdownFile {...formProps(code)} />
            <LessonTextPreview
              title={formProps(code).value.title ?? ""}
              content={formProps(code).value.content ?? ""}
              language={code}
              clipboard={clipboard}
            />
          </EditForm>
          {/* Only a Draft's text can change, so only a Draft warns. */}
          {lesson.status === "DRAFT" && narrationWarnings[code] && (
            <p role="status">
              Lesson Text saved.{" "}
              {narrationWarnings[code].audioKnown
                ? `The current ${code} audio may no longer match it;`
                : `Could not check for ${code} audio; if there is any, it may no longer match;`}{" "}
              upload a new rendition if the narration needs replacing.
            </p>
          )}
        </div>
      ))}
      <CurrentAudio
        key={`${languageCode}:${audioReads}`}
        call={call}
        target={{ lessonId: lesson.id, languageCode }}
        onRead={(audio) =>
          learnAudio(
            languageCode,
            audio === undefined ? undefined : audio !== null,
          )
        }
      />
      {/* Not keyed by Language: a failed attempt stays visible after switching tabs. */}
      <AudioUpload
        call={call}
        putObject={putObject}
        target={{ lessonId: lesson.id, languageCode }}
        unavailable={uploadUnavailable}
        onStatusChange={setUpload}
        onComplete={(uploaded) => {
          // Completion made this rendition current, whatever the panel's next read reports.
          learnAudio(uploaded.languageCode, true);
          // The new rendition was made for the text as it is now.
          setNarrationWarnings((current) => ({
            ...current,
            [uploaded.languageCode]: undefined,
          }));
          setAudioReads((count) => count + 1);
        }}
      />
      <h3>Lesson Sources</h3>
      {lesson.lessonSources.length === 0 && <p>No Lesson Sources.</p>}
      <ul className="lesson-sources">
        {lesson.lessonSources.map((source) => {
          const form = sourceForm(source.id);
          return (
            <li key={source.id} className="card">
              <SourceLabel {...source} />
              <EditForm
                name={`Lesson Source ${source.url}`}
                fields={referenceFields}
                validate={validateReferences}
                status={formState(form, true)}
                onSave={(submitted) =>
                  editor.saveReferences(source.id, submitted)
                }
                {...formProps(form)}
              />
              <ConfirmButton
                className="danger"
                aria-label={`Detach ${source.url}`}
                disabled={readOnly || detachingNow || editor.writing}
                message={
                  isDirty(form)
                    ? "Detach this Source and discard its unsaved references?"
                    : null
                }
                confirmLabel="Detach"
                onConfirm={() => editor.detach(source.id)}
              >
                Detach
              </ConfirmButton>
              {editor.detachFailure?.key === source.id && (
                <ErrorMessage error={editor.detachFailure.error} />
              )}
            </li>
          );
        })}
      </ul>
      <SourceFinder
        call={call}
        onUnsavedChange={setFinderUnsaved}
        onSourceUpdate={editor.correctSource}
        readOnly={readOnly}
        attach={{
          attachedIds: lesson.lessonSources.map((source) => source.id),
          busy: detachingNow,
          onAttach: editor.attach,
        }}
      />
      <Publication
        call={call}
        lesson={lesson}
        dirty={dirty}
        busy={uploading || detachingNow}
        publish={editor.publish}
        archive={editor.archive}
        deleteDraft={editor.deleteDraft}
        onDelete={onDelete}
      />
    </section>
  );
}
