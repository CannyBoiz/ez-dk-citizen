// Loads a drafted .md file into a Lesson Text's form, read in the browser and never uploaded: a
// leading `# heading` becomes the Title, so it is not repeated in the content. The tab's Save
// stores it, like typed text.
import { splitTitle } from "@ez-dk-citizen/lesson-text";
import { useState } from "react";

import type { Values } from "../../../shared/components/EditForm";

export function LoadMarkdownFile({
  value,
  onChange,
  readOnly,
}: {
  value: Values;
  onChange: (value: Values) => void;
  readOnly: boolean;
}) {
  const [failed, setFailed] = useState(false);

  async function load(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setFailed(false);
    try {
      // Blob.text() decodes UTF-8, so Thai marks and Danish letters survive.
      onChange({ ...value, ...splitTitle(await file.text()) });
    } catch {
      // Such as a file moved or changed since it was chosen; choosing it again re-reads it.
      setFailed(true);
    } finally {
      // Cleared, so choosing the same file again, after editing or a failed read, reads it again.
      input.value = "";
    }
  }

  return (
    <>
      <label>
        Load .md file
        <input
          type="file"
          accept=".md"
          disabled={readOnly}
          onChange={(event) => load(event.currentTarget)}
        />
      </label>
      {failed && (
        <p role="alert">The file could not be read. Choose it again.</p>
      )}
    </>
  );
}
