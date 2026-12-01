# Step 1a–1b: fact list and fact check

## 1a. Fact list

1. Read the term list.
2. Read the named pages or sections of the Source, and only those.
   - A PDF: the Read tool's `pages` parameter needs `pdftoppm`. If it is missing, stop and tell the admin to install `poppler-utils` (`sudo apt install poppler-utils`).
   - A URL: get the section's text word for word, not a summary.
3. Write `.local/lessons/<name>.facts.md`:

   ```markdown
   Source: <the PDF path or URL>, <the pages or sections the admin named>
   PDF page = printed page + <N>

   - Folketinget has 179 members, 2 from Greenland and 2 from the Faroe Islands (p. 54)
   - Quote (p. 12): "<the Source's exact Danish words>" Gloss: "<literal English>"
   ```

   - One **bare fact** per line, in English: a single claim, stated plainly, with no explanation or example and none of the Source's sentences.
   - Each line cites the page number printed on its page, `(p. 54)`, or for a webpage its section, `(section "…")`. Add the offset line only when the PDF's page index differs from the printed numbers: N is a page's index in the PDF minus the number printed on it.
   - A **quote** only where the exact wording matters, such as an oath or a Grundloven article: short, in the Source's exact words, with a literal English gloss.
   - Name each Danish exam term by its English in the term list, which may be the Danish name itself, as with Folketinget. For one without a row, settle the English and add the row, leaving Thai empty.

Done when every fact the named pages state has its line.

## 1b. Fact check

1. Dispatch a **fresh** subagent with the Agent tool, type `general-purpose`, so it brings none of your reading or writing. Give it this prompt, filled in:

   > You are checking a fact list you didn't write against its Source. Source: `<the PDF path or URL>`, pages or sections `<…>`. Fact list: `.local/lessons/<name>.facts.md`. New Danish terms: `<each Danish term you added to the term list, or none>`. If the list has a `PDF page = printed page + N` line, the PDF page index is the cited page plus N. Reading a PDF needs `pdftoppm`; if it is missing, say so and stop.
   >
   > Check every line against the page or section it cites, and every new Danish term against the pages. Report each line the page doesn't support: a claim the page doesn't make, a wrong number or name, an overstatement, a wrong page, or a quote whose words differ from the page. Report each Danish term the pages don't write in exactly that form. For each, give the line or term, then the page's relevant Danish, quoted, with a literal English gloss. End with how many lines and terms you checked and how many you reported. Change no files.

2. Fix each reported line or term from the Danish the report quotes, or drop it.
3. Dispatch one more fresh subagent with the same prompt, giving just the fixed lines and terms in place of the fact list and new terms. Drop each line or term it reports again.
4. Show the admin the reports, the lines you fixed and dropped, and the final list.
5. Stop. Ask the admin to review the list: each line must be a bare fact. Then tell them to start a new session for step 1c:

   ```text
   /clear
   /write-lesson-text .local/lessons/<name>.facts.md
   ```
