# Mock interview and new NIMBUS features: plan

Date: 2026-12-03. Status: **approved. Phases A, B1 and B2 are built (B2 on 2026-12-04): the mock interview is
under Career tools at `/interview`, and the NIMBUS tool "Find my results" is removed. Next is phase C (voice), on your
command.** On the server set `RESUMETRICS_AI_MODEL_INTERVIEW=openai/gpt-oss-120b`: the smaller default model writes
weaker questions and better answers. Allowance: 1 quick interview a month on Free, 8 on Pro and Lifetime
(`INTERVIEWS_PER_MONTH` in `shared/plans.js`).

## Summary

- A **Mock interview** page: pick a resume and a job, Nimbus interviews you as HR, scores each answer out of 10 and
  shows a better one. Answer by typing or speaking.
- **Seven new AI features**, six recommended.
- Two things block this before any building: the microphone is switched off by the app's own security headers, and the
  free AI key can only carry a few interviews a day.

## Part 1: Mock interview

### Name clash

There is already a NIMBUS tool called "Interview me". It collects facts for bullets. Rename it **Find my results**, and
call the new feature **Mock interview**.

### How it works

**1. Set up** (one screen)

- Resume: any saved one.
- Target job: paste the post, pick a saved job from the job tracker, or type a role and company.
- Round: HR screen, hiring manager, role knowledge, or mixed.
- Length: quick (5 questions) or full (10).
- Interviewer: friendly, neutral or tough.
- Answers: type or speak. Feedback after each answer (default) or only at the end.

**2. The questions**

Nothing is fixed and there is no question bank to pull from. Every interview's questions are worked out for this resume,
this job and this industry, in four steps before the interview starts:

1. **Study.** Build a case file on the candidate: each claim on the resume worth testing (with the line it comes from),
   what the job asks that the resume does not show, oddities in the dates (gaps, short stays, overlaps, worked out by
   code), and what this industry and role actually worry about.
2. **Draft widely.** Write about three times as many questions as needed. Each records what it is testing, the resume
   or job line behind it, why an HR person would ask it, what a strong answer shows and how hard it is.
3. **Challenge.** A second pass acts as a hiring panel and throws out any question that:
   - would make sense for a different candidate (generic);
   - can be answered with a rehearsed line (not tricky enough);
   - is not something an interviewer in this industry would ask;
   - repeats another, is unclear, or touches age, marriage, religion, caste, health or family plans.
4. **Select and order.** Code checks that every kept question quotes a real resume or job line, that none resembles one
   asked in an earlier session, and that the round is covered, then orders them from warm-up to hardest.

If too few survive, the draft step runs again for the missing areas. A weak question is never used to fill the count.

Kinds of tricky question the drafter aims for, always built on the person's own facts:

- **Drill into a number:** "You cut payment errors by 61%. Measured against what, and over how long?"
- **Your part versus the team's:** "What would have happened to that project if you had been away a month?"
- **Trade-offs:** "What did you give up to get it done that fast?"
- **Pressure on a gap:** "This role runs on Kubernetes. I don't see it anywhere. Why should that not worry me?"
- **Industry dilemmas:** a nurse short-staffed with two patients calling; a salesperson asked to promise a feature that
  does not exist; a teacher facing a parent who disputes a mark.
- **Consistency:** a follow-up that tests an earlier answer against another one.

Different every time: past questions are kept per person and ruled out, and each session takes different angles on the
resume. Follow-ups (at most two per question) are written from what you actually said. The opening is tailored too.

**How we will know the questions are good:** before any interview screen is built, phase B1 produces question sets for
test resumes from at least five careers, and for yours, for you to read and reject. Code measures that every question
is tied to a line and that three runs on one resume do not repeat. Whether a question sounds like a real HR is a
judgement: ideally someone from each field reads them, since the model can be wrong about an industry.

**3. After each answer**

| Criterion | 0 to 2 | Judged by |
|---|---|---|
| Answers the question | off topic, partly, directly | model |
| Real example | none, vague, concrete | model |
| Structure | rambling, partial, situation → action → result | model |
| Fits this job | no link, some, clear | model |
| Delivery | length, filler words, pace | code |

- The score out of 10 is the sum, added by code.
- For each criterion the model must quote the words it judged. Code checks the quote is really in the answer.
- If scoring fails, the answer shows "not scored", never a made-up number.
- Accent and second-language grammar are never scored.
- **Better answer**: built from your answer and your resume only. A missing fact appears as a blank for you to fill
  ("[how many people]"). It goes through the same fact check as other NIMBUS writing.
- Buttons: **Try again** (re-answer and compare) or **Next question**.

**4. Report**: score per criterion, strongest and weakest answers, three things to practise. Past sessions are kept so
progress is visible, and can be deleted. New facts you mention can be saved to the resume, only if you agree.

The page says plainly that this is practice, not a prediction. I found no study showing AI mock interviews improve real
interview results.

### Speaking instead of typing

| Engine | Cost | Good | Bad | Verdict |
|---|---|---|---|---|
| Groq Whisper large v3 turbo | $0.04 per audio hour, 10 s minimum per clip | Works across browsers, word timestamps, provider already used | Audio leaves the device | **Use** |
| Browser Web Speech API | Free | No server work | Uneven browser support; some browsers send audio to their own servers | Not the main route |
| Moonshine, on the device (MIT for English) | Free | Private | Model download; no Indian English model named | Test later |
| Vosk small Indian English (Apache-2.0, 36 MB) | Free | Small | Published word error rate about 49% on a lecture benchmark | Reject |

- Tap to speak, tap to stop. The transcript is shown and can be corrected before scoring.
- Audio is transcribed and thrown away, never stored. The privacy page says so.
- Nimbus can read questions aloud with the browser's built-in voice (a switch, off by default). Kokoro was ruled out:
  no Indian English voice.
- Stopping automatically on silence ([ricky0123/vad](https://github.com/ricky0123/vad), ISC, model MIT) can come later.
- To test: whether Whisper keeps "um" and "like". If it drops them, filler counting is left out.

### Must change first

- `vercel.json` and `server/middleware/securityHeaders.js` send `microphone=()`, which blocks the microphone. It must
  become `microphone=(self)` on the pages. Check the Vultr nginx headers too, and serve over HTTPS.

### Cost and capacity (estimates)

Designing the questions this carefully costs more. A full interview is about 60,000 AI tokens and 15 minutes of audio.

| | Estimate |
|---|---|
| Free Groq key (8,000 tokens a minute, 200,000 a day per model) | about 3 interviews a day per model for all users together, and a start that waits minutes on the per-minute limit |
| Paid key, per interview | about $0.03 for the text and $0.01 for the audio, near ₹3 to ₹4 |

Prices are from third-party reports of a rise around 1 December 2026; check Groq's console. The rate limits are what
the app is configured for; the page I read did not say which plan its table is for.

**A paid key is needed before this goes to real users.**

Proposed limits: Free gets one quick interview a month; Pro and Lifetime get 8 full interviews a month. Lifetime must
be capped, or a one-time payment covers unlimited cost.

## Part 2: New AI features

Chosen where AI clearly beats doing it by hand: seeing your resume as a stranger, drafting many versions from the same
facts, translating between fields, and reading many sources quickly. For writing help there is real evidence: in a field
experiment, job seekers given
[algorithmic writing help were hired 8% more often](https://www.nber.org/papers/w30886) (grammar and clarity help, not
today's chat models).

| # | Feature | What the person gets | Why not by hand | Kept honest by | Plan | Size |
|---|---|---|---|---|---|---|
| 1 | **Recruiter's read** | What a recruiter concludes on a first pass for this job, their three doubts, what they would ask, and which tool fixes each | Nobody can read their own resume fresh | Gaps and short stays are worked out by code; every doubt quotes the line it is about | Pro, one free | M |
| 2 | **Application answers** | Paste a form's questions and character limits; get answers | Repetitive, slow, different on every form | Resume and saved facts only; limits enforced by code; asks when a fact is missing | Pro, 3 free | M |
| 3 | **Messages** | Referral request, note to a recruiter, follow-up, thank-you, attached to a job in the tracker | People freeze on these or skip them | No invented contacts, meetings or dates; 60 to 120 words | Pro, 3 free | S |
| 4 | **Company brief** | What the company does, recent news, what to mention, what to ask, with source links. Feeds the interview and the letter | An hour of searching per company | Only what the search returned, each line linked; only the company and role are sent | Pro | M |
| 5 | **LinkedIn profile** | Headline, About and role descriptions written for LinkedIn, with copy buttons | A different voice from a resume; most people leave it empty | Resume facts only; length limits in code; no scraping of LinkedIn | Free headline, Pro rest | S |
| 6 | **Career switch** | Your experience reworded for a new field, the skills that carry over, and the honest gaps | Hard to see from inside your own field | Occupation skills from O*NET; nothing claimed that you have not done | Pro | L |
| 7 | Story bank (optional) | Six to eight ready examples (conflict, failure, leading) for interviews and forms | Recalling them under pressure is hard | Built from your answers; you confirm each | Pro | M |

An eighth idea, a short learning plan for what a job asks and you lack, can wait: without a trusted course list it would
invent resources.

### Deliberately left out

- Feeding answers during a real interview. That is cheating the employer.
- Auto-applying to jobs, and scraping LinkedIn. Both break sites' terms.
- Salary figures. There is no reliable source here, so the model would guess.

## Open source to borrow

| Project | License | What we take |
|---|---|---|
| [Abhyas](https://github.com/Samyak9109/Abhyas) | MIT | Code-controlled follow-ups; "not scored" fallback. Not its question bank |
| [InterviewThread](https://github.com/weiyu1029/Interview_Thread_AI) | MIT | Question coverage plan; "no source, no claim" rule for better answers |
| [OpenInterview](https://github.com/KeentGG/OpenInterview) | Apache-2.0 | Planning all questions before the call. Its live voice stack (LiveKit) is too heavy for us |
| [tech-interview-handbook](https://github.com/yangshun/tech-interview-handbook) | MIT | Behaviour themes as a coverage checklist only; no question is asked as written |
| [Resume-Matcher](https://github.com/srbhr/Resume-Matcher) | Apache-2.0 | Interview prep, outreach and follow-up prompts |
| [O*NET](https://www.onetcenter.org/license_db.html) | CC BY 4.0, credit required | Skills and tasks by occupation, for career switch and role questions |

Most of these are small, young projects (0 to 4 stars for the interview ones), so we take ideas and wording, not their
code as a dependency. [SHUBU-07/AI-Interview-Coach](https://github.com/SHUBU-07/AI-Interview-Coach) has no license:
nothing is copied from it. Checking quotes against the answer is a general technique we write ourselves.

The rubric is our own. It follows the usual structured-interview method of fixed levels per criterion, as in the
[US OPM guidance](https://opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews).

## Build order

Each phase is built, tested and committed on its own, on your command.

| Phase | Work | Done when |
|---|---|---|
| A (built) | Rename to "Find my results"; microphone header; privacy text; interview model setting | You record on the deployed site at `/mic-check.html` |
| B1 | The question engine alone, no screen | You have read question sets for several resumes and accept them |
| B2 | Mock interview, typed: setup, session, scoring, better answer, report | A full session scores and reports; invented facts are refused across five careers |
| C | Voice answers and read-aloud; remove `mic-check.html` | Tried by you with your own voice; transcript editable |
| D | Company brief | Every line links to a source |
| E | Recruiter's read | Every doubt points to a line |
| F | Application answers and messages | Limits hold; nothing invented |
| G | LinkedIn profile | Copy-ready within limits |
| H | Career switch, then story bank if wanted | Tested on three field changes |

New server parts: interview and transcription routes with sign-in, size and rate limits; a private store of sessions
with database rules; a monthly interview allowance separate from AI edits. The page uses the app's existing look.

Before phase A: the `rebrand` branch has unpushed commits from the last rebuild that you have not yet tried signed in.

## Still to decide

1. Paid AI key: the careful question design effectively needs one.
2. Limits: one free quick interview a month, 8 for Pro and Lifetime?
3. Story bank: include it?

## Limits of this research

- I read project pages and some of their files; I did not run any of them.
- Usage surveys on job-seeker AI are mostly vendor blogs that disagree, so the feature choice rests on judgement.
- Browser support for built-in speech recognition could not be confirmed.
- Nothing about scoring quality is proven until it is tried on real answers.
