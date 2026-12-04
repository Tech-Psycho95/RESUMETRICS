# Honest scoring, correct reading, and five new skills

Date: 2026-12-04. Status: **Phase 1 (reading files), phase 2 (the strict score) and five resume-editing tools are built.
Phase 3 (screens) is built: the upload review and the export check show the new score, with spelling checked.
The Refile Hiring portal moved to the new checks too, and the old checklist (`shared/atsStandard.js`) is gone.** Part 3 below was replaced: you asked for tools that edit the resume, not
the five in the first draft ("Is this job real?" and the others are set aside).

## Part 1: The scoring engine

**Verdict: it is not good enough. It cannot tell a strong resume from an empty one.**

I ran made-up resumes through the same code the upload screen uses:

| Resume | Score today |
|---|---|
| Strong: measured results, real summary | 99 |
| Gibberish ("Led asdf 1", "Built qwerty 2") | 99 |
| Weak: "responsible for work", "did sales" | 97 |
| One job with no bullets at all | 97 |
| The same bullet copied six times | 97 |
| No experience and no projects | 95 |
| Only a name, email and phone | 86 |

The screen also says "Provisional score", but the big number is what people read.

### Why

1. **It is a file-format checklist, not a quality score.**
2. **Checks that cannot run are dropped, not failed.** On an upload, columns, photos, tables and fonts are never looked
   at. The "formatting" quarter is then scored on two easy checks (page count, email in the text), and "parsing" is full
   for any PDF with text.
3. **Bullets are worth about 1 point in 100.** A professional filename is worth as much.
4. **Empty sections pass.** No jobs and no education score full marks on those rules.
5. **Nothing looks for** spelling, repeated bullets, duty wording, keyword stuffing, hidden text or fit to a role.
6. **Any digit counts as a result**, so "React 18" is a measured outcome.

Was this a shortcut? The upload scan was written with layout deliberately left out. The change of 3 December that split
the score into four parts made it worse: the empty resume scored 78 before it and 86 after. The weakness was there
before that change too.

## Part 2: Reading the file

Tried with the app's own reader in the browser, on files made to be awkward.

| Problem | What happens | How serious |
|---|---|---|
| Two pages with your name and email at the top of each | Both are cut from every page before the AI sees them | Severe |
| Word file with contact details in the page header | Name, email and phone are lost entirely | Severe |
| Word file laid out as a table | Words are glued: `SKILLSSalesforceCold callingMS Excel` | Severe |
| PDF with two columns | Lines can interleave: `Cold calling Jan 2022 - Present` | High |
| PDF whose text is stored out of order | Education is read before the name | High |
| Spaced-out headings | `E X P E R I E N C E` is not recognised | Medium |
| "B.Com, DAVV Indore, 2019" | The AI filed 2019 as the start year, so education looks unfinished | Medium |
| The AI fails | A bare fallback (no jobs, no education) is still scored | High |

What worked: on one plain two-page resume the AI read all jobs, all 6 bullets, all 6 skills, the certificate and the
languages. Nothing checks its answer against the file, though, so a dropped line goes unnoticed.

## The fix

### Phase 1: read the file correctly

1. Order PDF text by where it sits on the page: find columns, read each top to bottom, rejoin spaced letters.
2. Word files: read page headers and footers; keep each table cell and paragraph separate.
3. Remove a running header only from page 2 onwards.
4. Check the AI's answer in code: every value must appear in the file; recover a missed email or phone; count the lines
   that did not make it in and show them on the review screen.
5. A partial or fallback read is **not scored**.
6. A test set of about 15 files (columns, tables, headers, two pages, several careers) with the right answer for each.

Done when every field in the test set is read correctly, or the screen says what was missed.

### Phase 2: an honest, strict score

Two answers instead of one blurred number.

**A. Can software read it?** Pass or fail with reasons, measured from the real file: columns, tables, photo, contact
details in the header, hidden or tiny text, page count, headings. A check that cannot run is shown as not checked and is
never counted as passed.

**B. How strong is it? Out of 100.** Worked out by code, so the same resume always gets the same number.

| Part | Points | Looks at |
|---|---|---|
| Results | 30 | Bullets that show an outcome with a real measure, not just any digit |
| Substance | 25 | Enough bullets per role, what you did rather than duties, no vague or stock phrases |
| Backing | 15 | Skills you list that your work actually shows |
| Completeness and consistency | 15 | Contact, full dates, gaps, order, education |
| Writing | 10 | Spelling, tense, punctuation, repeated lines |
| Focus | 5 | Length for your experience, a summary that names the role |

Hard limits, so format can never rescue empty content:

- no experience and no projects: at most 40
- jobs with no bullets: at most 35
- no email and no phone: at most 50
- text that is not real words: at most 20

Bands: 85+ strong, 70 to 84 good, 50 to 69 needs work, below 50 weak. Every lost point names the line and the fix.
Fit to a particular job stays in Job tailoring.

**The AI does not set the number.** HackerRank's open-source scorer lets a model judge, and its own page links to
reports of one resume getting scores from 74 to 90 across runs, and of hidden text inflating scores
([hiring-agent](https://github.com/interviewstreet/hiring-agent), MIT).

How we prove it is fair: the points above are a starting proposal. Tests fix the expected band for each resume (the
seven above must land far apart), and your 20 Personal Assistant test resumes must come out in their expected order.

**What changes for users:** many resumes that show 95 today will show 40 to 70. The Refile Hiring portal uses the same
checklist, so its numbers change too.

**Phase 3:** the review screen and the export check show the two answers and the lost points.

## Phase 2 as built (2026-12-04)

`shared/strengthScore.js` (out of 100), `shared/readability.js` (pass, fail or unverified) and `shared/fileFacts.js`
(columns, images, hidden and tiny text, Word tables and header-only contact, measured as the file is read).

Limits added while building, because a tidy resume earned about 55 points before showing a single result:

- not one figure in any bullet: at most 60
- fewer than one bullet in four showing a measured result: at most 74 to 83, so "Strong" needs results
- fewer than three different bullets: at most 45; keyword stuffing: at most 50; hidden text: at most 40

Where made-up resumes landed: strong 100, ordinary 58 to 61, duties only 32, empty job 18, no work 12, name and contact
only 7, gibberish 20, one bullet copied six times 45.

**A correction to the plan above:** your 20 Personal Assistant resumes are ranked by fit to one job, which is not
strength, so the score is not made to follow that order. They land between 74 and 83: tidy, with the size of the work
but few results.

Not yet: white text on a coloured page is not flagged; Code cannot tell whether a figure
is true.

## Part 3: Five resume-editing tools (built)

In the NIMBUS panel. Nothing the AI writes is applied until the person accepts it.

| Tool | What it changes | Kept honest by | Plan |
|---|---|---|---|
| ATS Adjustment (no AI unless you type a request) | Dates written one way, symbols and skill ratings removed, standard headings and order, newest first, filler and repeated skills, personal details; adds skills the bullets already show | Code only; applied at once with one Undo; says what changed | Free |
| Fix my English | Grammar, tense and unclear sentences, line by line | Before and after; every number must survive; new facts refused | Free |
| Reorder results | Moves an outcome already stated to the front of the line | Same checks; lines with no outcome are left alone | Pro |
| Lead with your best | Order of bullets and projects for a role | Code refuses any change of wording; jobs and education never move | Free |
| Headline for your role | The line under the name | At most 14 words; claims the target role only if the resume shows it | Free |

Each of the five has a typing box (up to 4,000 characters): NIMBUS takes what matters from it, within what the tool is
allowed to change. Free and Pro for the new ones are a first choice, yours to change. Each AI run counts as one AI edit.

Ideas looked at: [Resume-Matcher](https://github.com/srbhr/Resume-Matcher) (Apache-2.0) cleans AI-sounding phrases and
asks questions to strengthen weak lines. The first is already in the Checks list; the second is the question flow you
moved out of NIMBUS. No code or wording was copied.

## Order from here

| Step | Work |
|---|---|
| Done | Phase 1, reading |
| Done | The five editing tools |
| Done | Phase 2, scoring |
| Done | Phase 3, screens |
| Done | Hiring portal on the new checks (2026-12-04) |

In the portal, strength and readability are shown for each resume and screen nobody out. Strength settles ties, its
detail points make the 5% completeness part of the match, and a file with hidden text is flagged. Your 20 test resumes
rank in the same order as before.

## Limits of this check

- The resumes and files were made up by me. Real ones will show more faults.
- Phase 1 is tested on about ten awkward layouts; the AI's own reading was tried on two resumes, with the smaller local
  model. Scanned PDFs are still refused.
- The editing tools were tried with the real model on one nurse's resume.
- Not tried: scanned PDFs (rejected today), Word text boxes, the HR portal's own file measurements.
- For the open-source projects I checked licences on GitHub and read parts of their pages; I did not run them.
