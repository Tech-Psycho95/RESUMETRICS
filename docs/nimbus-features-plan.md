# NIMBUS: from free chat to a feature menu (resume editor and cover letter)

Status: **built** (revision 2). See "As built" at the end for the few places the build differs from this plan.

## What changes for the person

Today NIMBUS opens with a free text box in both the resume editor and the cover letter studio. The person types
anything, and the model has to guess which of its operations they meant. That guess is where most bad turns come
from. Both editors get the same new mechanics:

1. **No free text box.** NIMBUS opens on a **feature menu**: a search field (it filters features; it is not a
   chat), category tabs, and feature cards. Each card has a name, one line on what it does, a PRO badge where
   needed, a small "AI" or "Instant" tag, and a greyed-out reason when it can't run yet ("Add an experience entry
   first", "Paste a job post first").
2. **"Suggested for you"** sits at the top of the menu, built from the editor's own checks: no summary leads to *Write
   a summary*, misspellings lead to *Fix spelling & grammar*, a letter over 400 words leads to *Shorten my letter*.
3. **The selection drives the menu.** Clicking a bullet, the summary, a project or a letter paragraph brings that
   element's features to the top ("For this bullet: Rewrite · Shorten · Add a number · Fix spelling").
4. **Picking a feature opens the chat bar.** NIMBUS asks that feature's questions one at a time, with quick-reply
   chips. A choice question shows chips only; a typed answer opens the input. Optional questions get *Skip*. A
   line shows "Question 1 of 3", and *Cancel* goes back to the menu. The text box only exists while NIMBUS is
   waiting for an answer.
5. **Then it runs.** Results use what already exists: steps with ticks, suggestion items with an arrow to apply
   (hover previews on the page), and option cards for fonts, colours and templates.
6. **When the task finishes, the menu comes back.**
   - Direct edits finish on the green tick. The menu returns about a second later.
   - Suggestion lists and option cards stay open until the person presses **Done** (or *Apply all*). Then the menu
     returns.
7. **Executed tasks.** Just below the NIMBUS cloud, a collapsed bar reads **"Executed · 4"**. Clicking it opens a
   numbered list of every task run in this resume (or letter), newest last:

   > **1. Rewrite my summary** ✓ · 10:42
   > Lead with: *Projects* · Length: *2 lines*
   > Rewrote the summary to open with your computer-vision project.
   >
   > **2. Add numbers to my bullets** ✓ · 10:47
   > "Cut load time by how much?" → *40%* · "How many users?" → *Skipped*
   > 2 of 3 changes applied.

   Each entry has the feature name, the status mark, the time, every question with the person's answer, NIMBUS's
   one-line result, and its suggestion items, still with their apply arrows if any were left unapplied. The list
   is saved with the resume/letter conversation, so it survives reloads. Older free-text conversations stay
   readable at the top of this list, marked "Earlier chat".
8. **Undo** is a button on the last finished task and in the Executed list (typing "undo" is gone with the box).
9. **The edit allowance shows in the panel header**: "3 of 5 AI edits left on this resume", with a small ring.
   Instant features show "Instant · doesn't use an AI edit".

## How each feature is defined (one catalogue, shared by client and server)

New file `shared/nimbusFeatures.js`, with a `resume` list and a `letter` list. Each feature declares:

| Field | Meaning |
|---|---|
| `id`, `label`, `blurb`, `category` | What the menu shows |
| `engine` | `local` (runs in the browser, no AI: instant, free, unlimited) or `ai` (server, model call, counts as one AI edit) |
| `tier` | `free` or `pro` (see the plan rules below) |
| `needs` | Preconditions: has experience, has a summary, a job analysed, a bullet selected… Unmet means the card is disabled with a reason |
| `questions` | Ordered list: `{ id, text, kind: choice \| text \| entry \| section \| bullet \| paragraph, choices, optional, max }`. `entry`/`section`/`bullet`/`paragraph` questions build their chips from the document ("Which role? · Intern at Acme · Tutor at …") |
| `ops` | **Allow-list** of operations this feature may return. The server rejects anything else |
| `mode` | What the turn must be: `edit` (applies directly, with Undo), `suggest` (items to approve) or `options` |
| `task` | The feature's own prompt block (AI features only) |

**The server stops accepting free instructions** for both resumes and letters. The client sends
`{ feature, answers, resumeId }`. The server:

1. looks the feature up;
2. checks the plan (tier) and the resume's AI-edit allowance;
3. checks every answer: it must be one of the offered choices, a real entry or paragraph index, or text within its
   length;
4. builds the instruction itself from the feature's template;
5. sends only that feature's task and allowed operations to the model.

The existing validators, fact guard and `keepToRequest` all stay. On top of them, every returned operation must be
in the feature's `ops`. Typed answers count as the person's own facts, so "add a project" with pasted details can
use those details, as it can today.

## Free and Pro

**Rule:** a feature that changes **one thing** (one field, one entry, one paragraph, one choice) and uses little AI
is **Free**. A feature that scans or rewrites the **whole** resume or letter, or plans across sections, is **Pro**.
**Instant (local) features are free for everyone, unlimited, and never count as AI edits**, because they cost
nothing to run.

| | Free | Pro |
|---|---|---|
| Instant features (spacing, size, dates, sections, links…) | All, unlimited | All, unlimited |
| AI features | Single edits only | Every feature, including whole-resume ones |
| **AI edits per resume** (its cover letter shares the same count) | **5** | **100** |
| Safety cap per account per day (abuse guard, already exists) | 20 | 150 |

- **What counts as one AI edit:** one feature run that reaches the model and comes back with a result.
  - Answering its questions doesn't count, and neither does applying, previewing or undoing.
  - A run that fails (AI busy, nothing safe to change) is given back.
  - A suggestion list counts once, however many of its items are applied.
- **Where the count lives:** on the resume document in Firestore (`nimbus: { aiEdits, updatedAt }`), raised by the
  server in a transaction when a run succeeds. It is never trusted from the browser. Duplicating a resume copies
  its count (so duplicating can't reset it), and deleting the resume does not give edits back.
- **When it runs out:**
  - Free: the AI cards show "0 of 5 AI edits left on this resume", Instant features keep working, and a *See Pro*
    link opens the upgrade dialog.
  - Pro at 100: the cards say so. The limit lives in `shared/plans.js` (`AI_EDITS_PER_RESUME = { free: 5, pro: 100 }`),
    so it is one number to change.
- **Demo workspace** (Pro features, no account): counted in memory per demo session, same 100 limit.

### Billing page (`src/plan/PlanPage.jsx`)
- The **comparison table** gets new rows from the same constants: "AI edits per resume · 5 · 100", "Instant
  NIMBUS features · Unlimited · Unlimited", "Whole-resume AI (review, tone, tailor, fix all bullets…) · — · ✓",
  "Cover letter AI: single paragraphs · ✓ · ✓", "Cover letter AI: write the whole letter · — · ✓". The free and
  Pro card bullet lists update to match.
- **New "What you get from NIMBUS" visual** above the table:
  1. **AI edits per resume:** two horizontal bars, Free 5 and Pro 100, on a shared scale with the numbers labelled
     (5 is drawn small on purpose; that is the point).
  2. **Features available:** a ring per plan, e.g. Free "51 of 73 features" and Pro "73 of 73", split into Instant
     and AI segments.
  3. **Your usage** (signed in): one row per resume with a small meter, "Internship resume · 3 of 5 AI edits used",
     so the person sees where they stand before choosing.

  Built with the project's own CSS/SVG (no chart library), labelled for screen readers, and readable in light and dark.

## Resume editor features (58)

`Instant` = local, no AI, never counts. `AI` = model call, one AI edit.

### Summary & header (8)
| # | Feature | Asks | Does (operations) | Engine | Tier |
|---|---|---|---|---|---|
| 1 | Write a summary | Target role (chips from headline/roles, or type) · Length: 2 or 3 lines | `set_field summary` | AI | Free |
| 2 | Rewrite my summary | What to lead with: experience / projects / skills / goals | `set_field summary` | AI | Free |
| 3 | Shorten my summary | 1 line or 2 lines | `set_field summary` | AI | Free |
| 4 | Aim my summary at a role | The role (typed) | `set_field summary` | AI | Free |
| 5 | Write a headline | Target role · Style: title only / title + focus | `set_field headline` | AI | Free |
| 6 | Tidy my contact links | — | `remove_link` for duplicates (e.g. WhatsApp next to the same phone) | Instant | Free |
| 7 | Add a link | Address (typed) · Label: GitHub / LinkedIn / Portfolio / other | `append_link` | Instant | Free |
| 8 | Remove personal details | — | removal items for date of birth, marital status, religion and the like | AI | Free |

### Bullets (12)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 9 | Rewrite this bullet *(selection)* | How: stronger verb / shorter / show the result | `set_bullet` | AI | Free |
| 10 | Strengthen one entry's bullets | Which entry | `set_bullet` | AI | Free |
| 11 | Strengthen all bullets | — | items of `set_bullet` | AI | Pro |
| 12 | Add numbers to my bullets | NIMBUS asks one question per bullet (the number it needs) | `set_bullet` | AI | Pro |
| 13 | Add a number to this bullet *(selection)* | The number and what it measures (typed) | `set_bullet` | AI | Free |
| 14 | Shorten long bullets | — | `set_bullet` for every bullet over 30 words | AI | Pro |
| 15 | Fix weak openers | — | `set_bullet` for "Responsible for / Worked on / Helped" | AI | Pro |
| 16 | Write bullets for an entry | Which entry · What did you do there? (typed) | `append_bullets` | AI | Free |
| 17 | Add a bullet from my notes | Which entry · Your notes (typed) | `append_bullets` | AI | Free |
| 18 | Put the strongest bullets first | Which entry | `replace_bullets`, same bullets reordered (the server checks nothing was reworded) | AI | Free |
| 19 | Remove repeated bullets | — | items of `remove_bullet` | AI | Pro |
| 20 | Fix tense | — | `set_bullet`: past tense for finished roles, present for current ones | AI | Pro |

### Entries (7)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 21 | Add a project | Paste what it is and what you built · Links (optional) | `add_item projects` + `append_skills` | AI | Free |
| 22 | Add an experience | Role · Company · Dates (optional) · What you did (typed) | `add_item experience` | AI | Free |
| 23 | Add education | Degree · Institution · Years · Grade/coursework (optional) | `add_item education` | Instant | Free |
| 24 | Write a project description | Which project | `set_item_field description` | AI | Free |
| 25 | Fill a project's tech stack | Which project | `set_item_list techStack` (only technologies already in its text) | AI | Free |
| 26 | Order entries newest first | Which section | `move_item` by dates | Instant | Free |
| 27 | Order entries by relevance | Which section · Target role | `move_item` | AI | Pro |

### Skills (6)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 28 | Sort my skills into groups | — | `replace_skills` per group (same skills regrouped; the server checks none were added) | AI | Free |
| 29 | Remove duplicate skills | — | `remove_skill` (from the existing check) | Instant | Free |
| 30 | Add skills I already show | — | `append_skills` for tools named in bullets/projects but missing from Skills | AI | Pro |
| 31 | Add skills | List them (typed) | `append_skills` into the right groups | AI | Free |
| 32 | Drop filler skills | — | items of `remove_skill` ("hard-working", "team player" with nothing behind them) | AI | Pro |
| 33 | Match skills to my job | — (needs an analysed job) | `append_skills` only for skills the resume already shows | AI | Pro |

### Sections (7)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 34 | Reorder sections for my level | Student / fresher / experienced | `reorder_sections` (fixed orders per level) | Instant | Free |
| 35 | Rename a section | Which section · New name (common names as chips, or type) | `rename_section` | Instant | Free |
| 36 | Hide or show a section | Which section | `hide_section` / `show_section` | Instant | Free |
| 37 | Remove an entry | Which entry | `remove_item` (confirmed) | Instant | Free |
| 38 | Add certifications | List them (typed) | `append_list certifications` | Instant | Free |
| 39 | Add achievements | Describe them (typed) | `append_list achievements` (condensed to one line each) | AI | Free |
| 40 | Find unnecessary information | — | removal and trim items (today's "trim" review rules) | AI | Pro |

### Design & layout (10)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 41 | Fix spacing | Feels: crowded / sparse / uneven | `set_layout` density + gaps | Instant | Free |
| 42 | Fit on one page | — | `fit_one_page` (spacing and size only) | Instant | Free |
| 43 | Cut to one page | — | trim and remove items when spacing alone can't fit it (today's "Cut to one page") | AI | Pro |
| 44 | Change text size | Smaller / a bit bigger / bigger | `set_resume_style baseSize` (never below 12px) | Instant | Free |
| 45 | Change the font | Feel: modern / classic / technical / friendly | options: font cards | AI | Free |
| 46 | Change colours | Accent only / full palette · Mood: calm / bold / formal | options: colour or palette cards | AI | Free |
| 47 | Suggest templates | — | options: template cards | AI | Pro |
| 48 | Bold key results | — | `apply_marks` on numbers and outcomes in bullets | AI | Pro |
| 49 | Make headings stand out | Bolder / bigger / coloured | `set_element_style group:headings` | Instant | Free |
| 50 | Reset formatting | Everything / the selected element | `reset_style` | Instant | Free |

### Spelling, consistency & polish (6)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 51 | **Fix spelling & grammar** | Where: this element / one section / the whole resume | `set_field` / `set_bullet` / `set_item_field` items, wording only (the fact guard applies; names, tools and company names are left alone) | AI | Free (one element or section) · Pro (whole resume) |
| 52 | Make dates consistent | Format: "Jan 2025" / "01/2025" / "2025" | existing `dates-format` fix | Instant | Free |
| 53 | Write "Present" one way | Present / Current / Now | existing `dates-present` fix | Instant | Free |
| 54 | Fix bullet punctuation | Full stops / no full stops | existing `punctuation` fix | Instant | Free |
| 55 | Change tone | Concise / Technical / Leadership / Academic / Startup | today's `tone` task | AI | Pro |
| 56 | Review my resume | — | suggestion items, highest impact first | AI | Pro |

### Job (2)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| 57 | Tailor to my job | — (needs an analysed job) | today's `tailor` task | AI | Pro |
| 58 | Write a cover letter from this | — | opens the cover letter studio on *Write my letter* | Instant | Free |

**Resume totals:** 58 features. 19 are Instant (unlimited for everyone), 22 are AI and Free, and 17 are AI and Pro
(spelling counts once, in the Free group; its whole-resume scope is Pro).

## Cover letter features (15)

The letter's operations already exist (`replace_paragraphs`, `set_paragraph`, `insert_paragraph`,
`remove_paragraph`, `move_paragraph`, `set_letter_field`, `clear_letter_field`). The letter's layout settings
(margins, paragraph spacing, line height, size) live in its presentation (`letterPresentationOf`), so spacing and
size are Instant here too.

### Write (5)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| L1 | Write my letter | Which job (the analysed job, or role + company typed) · What drew you to this company? (typed, optional) · Lead with: experience / a project / a skill · Tone: formal / warm / confident | `replace_paragraphs` (Opening, Proof, Fit, Closing) | AI | Pro |
| L2 | Write the opening | Role and where you saw it (optional) | `set_paragraph` / `insert_paragraph` (opening) | AI | Free |
| L3 | Write "why this company" | What drew you to them? (typed) | `insert_paragraph` / `set_paragraph` (fit) | AI | Free |
| L4 | Write the closing | — | closing paragraph with a call to action | AI | Free |
| L5 | Add a paragraph about… | What it's about (typed) · Where: after which paragraph | `insert_paragraph` | AI | Free |

### Improve (6)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| L6 | Rewrite this paragraph *(selection)* | How: clearer / shorter / more specific / more confident | `set_paragraph` | AI | Free |
| L7 | **Fix spelling & grammar** | Where: this paragraph / the whole letter | `set_paragraph` items, wording only | AI | Free (paragraph) · Pro (whole letter) |
| L8 | Shorten my letter | Target: under 300 / under 250 words | `set_paragraph` across paragraphs | AI | Pro |
| L9 | Change tone | Formal / warm / confident / enthusiastic | `set_paragraph` across paragraphs | AI | Pro |
| L10 | Match it to the job | — (needs a job) | `set_paragraph` using the job's terms, facts from the resume only | AI | Pro |
| L11 | Cut repeated resume lines | — | `set_paragraph` where a paragraph only restates resume bullets | AI | Pro |

### Details & layout (4)
| # | Feature | Asks | Does | Engine | Tier |
|---|---|---|---|---|---|
| L12 | Address the letter | Name (optional) · Title (optional) · Company | `set_letter_field` recipient + matching greeting and sign-off | Instant | Free |
| L13 | Add a subject line | Subject (chips from the role, or type) | `set_letter_field subject` + show it | Instant | Free |
| L14 | **Fix spacing** | Feels: crowded / sparse / uneven | the letter's margins, paragraph gap and line height | Instant | Free |
| L15 | Fit on one page | — | spacing, then size, never below 12px | Instant | Free |

**Letter totals:** 15 features. 4 are Instant, 6 are AI and Free, and 5 are AI and Pro. Paragraph order (move
up/down) stays in the letter's own controls.

**Everything together:** 73 features. 23 are Instant, 28 are AI and Free, and 22 are AI and Pro. Free accounts
get 51 of the 73.

## Making sure they "execute properly"

- **Instant features** are pure functions (`src/nimbus/localFeatures.js`, `src/coverLetter/localLetterFeatures.js`)
  returning the same operation lists as AI turns, so they go through the same applier, preview, Undo and Executed
  list. Each gets unit tests.
- **AI features**: every one gets a case in `server/ai/evals/cases.js` (fixture resume/letter + answers → expected
  operation types and checks: summary written, no invented numbers, only allowed operations). `npm run ai:eval`
  runs them against the real model; the mock provider runs them in `npm test`.
- **Server tests:**
  - A free instruction without a feature is refused (resume and letter).
  - An unknown feature gives 400. So does a choice answer that wasn't offered, or an out-of-range entry or paragraph.
  - A Pro feature on Free gives 403. At 5 of 5 AI edits Free gets 429 with "no AI edits left"; Pro gets the same at 100.
  - A failed run gives its edit back.
  - An operation outside the feature's `ops` is rejected and repaired.
- **Store tests**: the edit count rises atomically, duplicating copies it, and the browser can't set it.
- **Catalogue test**: every feature's `ops` exist in the validator, every question kind renders, every `needs` rule
  is implemented, and every tier follows the rule.
- **Browser check** in the demo workspace: one feature from each category in both editors, end to end, including
  questions, Undo, the Executed list and the allowance counter; then the billing page visual in light and dark.

## Build order

1. `shared/nimbusFeatures.js` (resume + letter catalogues), `AI_EDITS_PER_RESUME` in `shared/plans.js`, and the
   catalogue test.
2. Server:
   - the `{ feature, answers, resumeId }` contract and answer checks;
   - per-feature prompts and `ops` allow-lists, for resume and letter;
   - remove the free-instruction path;
   - the per-resume edit counter in `resumeStore`, plus tests.
3. Instant features for resume and letter, plus tests.
4. UI in the shared `NimbusChat`:
   - replace the composer with the menu (search, tabs, suggested, selection-aware);
   - the guided question bar;
   - the Executed list under the cloud;
   - the Done and Undo buttons and the allowance ring.
5. Wire into `AppPages.jsx` (replaces `nimbusTools` and the free `run`) and `LetterStudio.jsx` (replaces
   `SUGGESTIONS`/placeholders and `LetterGuide` fixes become suggested features). Conversations save the Executed
   list.
6. Billing page: comparison rows, card bullets and the "What you get from NIMBUS" visual with per-resume usage.
7. Evals for every AI feature, then a browser walk-through. Update the help/guide copy that says to type to
   NIMBUS.

## Consequences worth knowing before you approve

- **Writing a whole cover letter in one go (L1) becomes Pro** under the "whole = Pro" rule. Free accounts can still
  write it paragraph by paragraph (L2–L5).
- **"Review my resume"** and "Anything unnecessary?" become Pro (they are free today).
- **Free accounts get far fewer AI calls**: 5 per resume, so 10 across their 2 free resumes, against 20 a day
  today. Instant features soften this: spacing, dates, sections, size and the like don't touch the allowance.

Changing any of these is a one-line edit in the catalogue or `shared/plans.js`.

## As built (differences from the plan above)

- **"Fix tense" is Instant, not AI Pro.** The editor's own tense check already knows the fix, so it costs nothing and
  is free for everyone. Totals are therefore: resume 20 Instant · 22 AI Free · 16 AI Pro; letter 4 · 6 · 5;
  everything 24 Instant · 28 AI Free · 21 AI Pro, and Free accounts can use 52 of the 73. The billing page reads these
  numbers from the catalogue, so they stay correct when a feature moves.
- **An edit feature may answer with a suggestion list** (still limited to that feature's operations); the task then
  waits for Done like any other list.
- **"Remove an entry"** sits under Entries (not Sections); removing a section's only entry hides the section instead,
  so its content is kept.
- **Undo** is on the finished task and as "Undo NIMBUS's last change" on the menu (not inside the Executed list).
- **Job fixes and Letter guide checks** that used to type into the chat now open the matching feature
  ("Add a bullet from my notes", "Write the opening", …) with the fix's question shown above it.
- **Real-model eval** (`npm run ai:eval -- --task features`, openai/gpt-oss-20b): 48/49 on the first full run;
  the one miss was a correct "nothing to change", now allowed for that case. Two prompt fixes came out of it
  (never send an empty edit; never guess a tool from a description).
