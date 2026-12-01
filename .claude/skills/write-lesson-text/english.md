# Step 1c: English Lesson Text

Input: the reviewed fact list, `.local/lessons/<name>.facts.md`. The fact list, the term list and the Lesson Text rules are all you read. The English is written from the list alone so it can't carry the Source's wording (ADR-0012), so the Source stays closed for this whole step. If this session has already read the Source, stop and tell the admin to run `/clear` and invoke the skill again.

1. Read the Lesson Text rules and the term list.
2. Write `.local/lessons/<name>.en.md`, the Lesson's original:
   - A `# Title` line first.
   - Explain in your **own words**, with your own headings and your own order.
   - Set each quote as a `>` quote with its page, its Danish then its gloss:

     ```markdown
     > "<the Danish words>" (p. 12)
     > "<the English gloss>"
     ```

   - Name each Danish exam term by its English in the term list.

   Done when every fact and quote of the list is in the Lesson Text, and nothing else is.
3. Reply with the pages and sections the Lesson Text used, as the Admin's Lesson Source fields take them: the Source, page from and page to, and section reference. A Lesson Source holds one page range, so when the pages used are not one run, list each page too.
4. Stop for the admin's review. Once they are happy with it, tell them to start a new session for step 2, so the fact list is out of context:

   ```text
   /clear
   /write-lesson-text .local/lessons/<name>.en.md
   ```
