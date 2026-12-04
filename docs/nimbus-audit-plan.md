# NIMBUS audit and rebuild plan

Date: 2026-12-03. Status: **built the same day on the `rebrand` branch.**

As built, differences from the plan below:

- Removing the old features happened together with the merge into new tools (phases 3 and 4).
- Free and Pro follow the proposal below. Pro is ₹75 a month or ₹599 a year; Lifetime ₹1,999.
- O*NET data and the all-MiniLM model were not needed and are not included.
- Resume-Matcher's verifier was not ported as code: the all-career fact check in `shared/factGuard.js` does that job.
- A final clean-up pass removed redundant labels and badges across the app.
- A vague claim with no number, name or listed ability can still get past the fact check. The person accepts every
  change, which is the safeguard.

## Verdict

There are 71 features today (56 resume, 15 cover letter; not 58). Most are single clicks the editor already has, or
the same AI rewrite offered under several names. The plan keeps **8 AI tools**, moves the mechanical work into
**automatic checks**, and hands spelling and grammar to an open-source engine.

| | Merged into AI tools | Becomes an automatic check | Replaced by an engine | Removed |
|---|---|---|---|---|
| Resume (56) | 22, into 6 tools | 13 | 1 | 20 |
| Cover letter (15) | 9, into 2 tools | 2 | 1 | 3 |

## Problems that matter more than the list

1. **The no-invention check only knows software skills.** Tested on a nurse resume that says only "Cared for patients on
   a medical ward". The check passed all of these: "Administered ACLS and BLS protocols", "Managed patients using Epic
   and Cerner", "Led a team of nurses". Only a number and "React" were caught. For anyone outside tech, NIMBUS can
   invent certifications, tools and responsibilities.
2. **Spell check is off on the resume page and letter page** (`spellCheck={false}`). Catching a typo there costs an AI
   edit, and the whole-resume check is Pro.
3. **AI capacity is one shared key.** The server is sized to 8k tokens a minute and 200k a day per model. At an
   estimated 5k tokens a run, that is about 40 runs a day per model for all users together. Do not sell more AI use
   until this is a paid key.
4. **Gemini fallback and privacy.** Google's terms for the unpaid Gemini tier say content may be used to improve
   Google products, may be read by human reviewers, and that personal information should not be submitted. Resumes are
   personal information. The privacy page names Groq but not Gemini. If the Gemini key is unpaid, turn the fallback off.
5. **Some things can only be done through NIMBUS today** (renaming a section, fit to one page, letter spacing). Each
   needs a normal control before its NIMBUS feature goes.

## The 8 tools that stay

### Resume

| Tool | Absorbs | How it becomes worth paying for |
|---|---|---|
| **1. Tailor to a job** (flagship) | tailor, order by relevance, match skills to job | Reads the post into requirements. Marks each as strong, related or no evidence. Rewords existing bullets for related ones, with before and after. Asks about missing ones, and leaves them out if the answer is no. Saves a tailored copy, then offers the letter. |
| **2. Interview me** (flagship) | add numbers to bullets, add a number to a bullet | One role at a time, 3 to 6 questions: scale, result, before and after, who benefited. Accepts a range or "skip". Questions fit the career. Answers are saved as the person's facts and reused by every other tool. |
| **3. Add from my notes** | add project, add experience, write bullets, add a bullet, add achievements | Paste anything (notes, a LinkedIn paragraph, a certificate line). It works out which entry it belongs to, shows the draft, then adds it. |
| **4. Improve bullets** | rewrite bullet, strengthen entry, strengthen all, shorten long, fix weak openers | One button on a bullet, an entry or the whole resume. Rewrites only bullets that have a problem and says which problem. |
| **5. Summary** | write, rewrite, shorten, aim at a role | One flow: target role and length. |
| **6. Fit to one page** | fit on one page, cut to one page, unnecessary information | Spacing and size first (free, instant). Only if still over, ranks what to cut, with the page count updating as items are accepted. |

### Cover letter

| Tool | Absorbs | How it improves |
|---|---|---|
| **7. Write my letter** | write letter, why this company, match to job | 180 to 300 words, one real story instead of repeated bullets, asks why this company, never invents a recipient. |
| **8. Rewrite** | opening, closing, add a paragraph, rewrite paragraph, shorten, change tone | Select text, choose shorter, warmer, more formal or more specific. |

### Rules every AI tool follows

- Every change is shown as before and after, with accept or reject per change.
- A check after the model runs: the original text must match; company, title, dates and degree are locked; any new
  number, skill, tool, certification or employer is rejected. It must work for all careers (problem 1).

## Automatic checks (free, instant, no AI, no menu hunting)

One "Checks" list that updates as the person types. Each row has **Fix** or **Show me**.

- Dates written one way; "Present" written one way; punctuation; tense
- Entries newest first; section order for the career level
- Duplicate links, duplicate bullets, duplicate and filler skills, skills shown but not listed, ungrouped skills
- Personal details recruiters don't need (date of birth, marital status and similar)
- Long bullets and weak openers (Fix opens Improve bullets)
- New: wording that sounds AI-written
- Letter: lines repeated from the resume; runs past one page
- Spelling and grammar underlined on the page itself

## Every feature and its verdict

"Tool N" = merged into that tool. "Check" = automatic. "Remove" = gone from NIMBUS.

### Resume

| # | Feature | Verdict | Reason |
|---|---|---|---|
| 1 | Write a summary | Tool 5 | Same job as 2 to 4 |
| 2 | Rewrite my summary | Tool 5 | Duplicate |
| 3 | Shorten my summary | Tool 5 | Duplicate |
| 4 | Aim my summary at a role | Tool 5 | Duplicate |
| 5 | Write a headline | Remove | Five words, typed faster than answering two questions |
| 6 | Tidy my contact links | Check | Rule-based |
| 7 | Add a link | Remove | Format panel has Add link |
| 8 | Remove personal details | Check | A fixed list does this without AI |
| 9 | Rewrite a bullet | Tool 4 | |
| 10 | Strengthen one entry's bullets | Tool 4 | Same action, wider scope |
| 11 | Strengthen all bullets | Tool 4 | Same action, wider scope |
| 12 | Add numbers to my bullets | Tool 2 | The most useful idea here |
| 13 | Add a number to a bullet | Tool 2 | |
| 14 | Shorten long bullets | Tool 4 | |
| 15 | Fix weak openers | Tool 4 | |
| 16 | Write bullets for an entry | Tool 3 | |
| 17 | Add a bullet from my notes | Tool 3 | Same as 16 |
| 18 | Put the strongest bullets first | Remove | Move them by hand; Tailor covers job order |
| 19 | Remove repeated bullets | Check | Text similarity |
| 20 | Fix tense | Check | Already rule-based |
| 21 | Add a project | Tool 3 | |
| 22 | Add an experience | Tool 3 | |
| 23 | Add education | Remove | A form with four fields |
| 24 | Write a project description | Remove | Tool 3 writes it with the entry |
| 25 | Fill a project's tech stack | Remove | Tool 3 and the skills check cover it |
| 26 | Order entries newest first | Check | Rule-based |
| 27 | Order entries by relevance | Tool 1 | |
| 28 | Remove an entry | Remove | Format panel |
| 29 | Sort skills into groups | Check | One-click fix; AI only for unknown skills |
| 30 | Remove duplicate skills | Check | |
| 31 | Add skills I already show | Check | |
| 32 | Add skills | Remove | Type them in the form |
| 33 | Drop filler skills | Check | Fixed list |
| 34 | Match skills to my job | Tool 1 | |
| 35 | Reorder sections for my level | Check | Fixed orders |
| 36 | Rename a section | Remove | **Build rename on the heading first** |
| 37 | Hide or show a section | Remove | Form has it |
| 38 | Add certifications | Remove | Form |
| 39 | Add achievements | Tool 3 | |
| 40 | Find unnecessary information | Tool 6 | |
| 41 | Fix spacing | Remove | Format panel page spacing |
| 42 | Fit on one page | Tool 6 | **Becomes a toolbar button** |
| 43 | Cut to one page | Tool 6 | |
| 44 | Change text size | Remove | Format panel |
| 45 | Change the font | Remove | Font picker |
| 46 | Change colours | Remove | Format panel |
| 47 | Suggest templates | Remove | Belongs in the template gallery |
| 48 | Bold key results | Remove | Cosmetic |
| 49 | Make headings stand out | Remove | **Add "apply to all headings" to the Format panel** |
| 50 | Reset formatting | Remove | Format panel reset |
| 51 | Fix spelling and grammar | Engine | Harper, underlined on the page |
| 52 | Make dates consistent | Check | |
| 53 | Write "Present" one way | Check | |
| 54 | Fix bullet punctuation | Check | |
| 55 | Tailor to my job | Tool 1 | Merged with the Job tailoring workspace |
| 56 | Write a cover letter from this | Remove | A navigation button, not a skill |

### Cover letter

| # | Feature | Verdict | Reason |
|---|---|---|---|
| L1 | Write my letter | Tool 7 | |
| L2 | Write the opening | Tool 8 | |
| L3 | Write "why this company" | Tool 7 | A question inside the letter flow |
| L4 | Write the closing | Tool 8 | |
| L5 | Add a paragraph about | Tool 8 | |
| L6 | Rewrite a paragraph | Tool 8 | |
| L7 | Fix spelling and grammar | Engine | Harper |
| L8 | Shorten my letter | Tool 8 | |
| L9 | Change tone | Tool 8 | |
| L10 | Match it to the job | Tool 7 | Should be the default |
| L11 | Cut repeated resume lines | Check | The letter guide already detects it |
| L12 | Address the letter | Remove | Details tab; greeting is already automatic |
| L13 | Add a subject line | Remove | Details tab |
| L14 | Fix spacing | Remove | **Add a spacing control to the letter first** |
| L15 | Fit on one page | Check | One-click fix |

## Open source

GitHub "resume skills" are mostly instruction files for AI assistants, not engines. Borrowing them means porting their
rules into NIMBUS prompts and into code checks.

### Use

| Project | License | What we take |
|---|---|---|
| [Harper](https://github.com/Automattic/harper) (harper.js 3.2.0) | Apache-2.0 | Spelling and grammar in the browser. Has an Indian English dialect and custom words, so names and tools are not flagged. Costs: about 20 MB of WebAssembly before compression, English only, and its docs call the API early access. Load lazily in a worker and pin the version. |
| [Resume-Matcher](https://github.com/srbhr/Resume-Matcher) | Apache-2.0 | The after-the-model verifier (protected fields, new-metric and new-skill detection), tailoring rules, AI-phrase list. It is Python, so we port the logic to JavaScript. **Do not copy** its exception that lets skills named in the job post through. |
| [mzupan/tech-resume](https://github.com/mzupan/tech-resume) | MIT | `scripts/lint.py` word lists and shape rules for the AI-wording check; `references/interview.md` for Tool 2; `references/cover-letter.md` for Tool 7. Written for tech, so lists need widening. |
| [vignzpie/resume-agent-skills](https://github.com/vignzpie/resume-agent-skills) | MIT | Question banks by career for Tool 2; strong, related, none scorecard for Tool 1. Healthcare, legal, finance and education are gaps we write ourselves. |
| [jirawatp/resume-career-toolkit](https://github.com/jirawatp/resume-career-toolkit) | MIT | Questions that draw out numbers; showing where each number came from. |
| [humanizer](https://github.com/blader/humanizer) | MIT | AI-writing patterns for the prompts. |
| [O*NET 30.2 database](https://www.onetcenter.org/license_db.html) | CC BY 4.0, credit required | Skills and tools across all careers, for the fact check and skill suggestions. US-centred. |

### Maybe later

[all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) with transformers.js (both Apache-2.0, about 23 MB):
matches job requirements to bullets by meaning, not exact words. Add only if keyword matching proves too weak in tests.

### Do not use

| Project | Why |
|---|---|
| [OpenResume](https://github.com/xitanggg/open-resume) | AGPL-3.0; using its code would pull this MIT project under AGPL terms |
| [Paramchoudhary/ResumeSkills](https://github.com/Paramchoudhary/ResumeSkills) | MIT, but tells people to estimate numbers and shows made-up figures a model can copy |
| [resumx/skills](https://github.com/resumx/skills) | MIT, but its statistics contradict its own sources. Only its "so what?" test is worth keeping |
| [Reactive Resume](https://github.com/reactive-resume/reactive-resume) AI | MIT, but its accept or reject idea is something we can build directly |

Licenses were read from repository pages and package listings, not from each LICENSE file. Before copying anything,
open the file, then add the notice to `THIRD_PARTY_NOTICES.md` and `licenses/`.

## Making it smooth

- Replace the menu, search box and category tabs. Six tools fit on one screen under the checks list.
- Start from the problem: a check or a selected bullet opens the right tool already filled in.
- At most 3 questions before a result, except the interview, which saves after each role.
- Ask once. Target role, job post and interview answers are remembered and reused.
- One path for an application: paste job, tailor, letter, mark as applied in the tracker.

## Build order (one phase at a time, only on your command)

| Phase | Work | Done when |
|---|---|---|
| 0 | Fact check for all careers; Gemini decision and privacy wording | The nurse examples above are rejected; tests cover five careers |
| 1 | Harper underlines on resume and letter | Typos show on the page with no AI; names and tools are not flagged; load size measured |
| 2 | Checks list, including the AI-wording check | Every "Check" row above works by clicking it |
| 3 | Missing manual controls, then remove the "Remove" features | Nothing a person could do before is lost |
| 4 | Tools 3 to 6 with before and after review | Evals on several careers show no invented facts |
| 5 | Tool 2, Interview me | Saved answers are reused by other tools |
| 6 | Tool 1, Tailor | One flow from job post to tailored copy |
| 7 | Tools 7 and 8 | |
| 8 | Plan page, landing, Help, evals and tests updated | No page mentions a removed feature |

Before phase 0: the `rebrand` branch has uncommitted ATS changes in 8 files. Commit or set them aside first.

## Decisions for you (later phases)

- **Free and Pro** (proposal): Free gets all checks, spelling, Summary and Improve bullets with 5 AI runs per resume.
  Pro gets Tailor, Interview and the letter writer with 30 runs.
- **Paid AI key:** needed before charging for AI.
- **Tailored copies:** free accounts have 2 resumes, so decide whether a tailored copy counts as one.

## Limits of this audit

The verdicts come from reading the code, plus one direct test of the fact check. I did not run all 71 features against
the live model or click through them in the browser, and I have no usage data on which ones people use.
