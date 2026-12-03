# Third-party notices

## Reactive Resume

Resumetrics includes adaptations of the fifteen Reactive Resume templates
(Azurill, Bronzor, Chikorita, Ditgar, Ditto, Gengar, Glalie, Kakuna, Lapras,
Leafish, Meowth, Onyx, Pikachu, Rhyhorn and Scizor) from
https://github.com/AmruthPillai/Reactive-Resume (`packages/pdf/src/templates`).
Their layouts, names and descriptions are recreated for the Resumetrics editor in
`src/components/templates/ReactiveTemplate.jsx` and
`src/components/templates/reactive-templates.css`.

Reactive Resume is distributed under the MIT License. The copyright and license
text is preserved in `licenses/REACTIVE_RESUME_MIT.txt`.

## Harper

Spelling and grammar underlines in the editor use `harper.js` 3.2.0 from
https://github.com/Automattic/harper, released under the Apache License 2.0
(`licenses/HARPER_APACHE_2.0.txt`).

## tech-resume and Resume-Matcher (writing rules)

The check for stock, machine-sounding wording (`shared/aiWording.js`) draws its word list from
https://github.com/mzupan/tech-resume (`scripts/lint.py`, MIT License,
`licenses/TECH_RESUME_MIT.txt`) and https://github.com/srbhr/Resume-Matcher (Apache License 2.0; the
license text is the same as `licenses/HARPER_APACHE_2.0.txt`). The lists were shortened and rewritten
in JavaScript.

## tech-resume and resume-agent-skills (interview questions)

"Find my results" (`shared/nimbusFeatures.js`) follows the questioning approach of
https://github.com/mzupan/tech-resume (`references/interview.md`, MIT License,
`licenses/TECH_RESUME_MIT.txt`) and https://github.com/vignzpie/resume-agent-skills
(MIT License, `licenses/RESUME_AGENT_SKILLS_MIT.txt`), rewritten for every career.

## tech-resume (cover letter shape)

The length and shape of cover letters (180 to 300 words, one story, a plain next step) follow
https://github.com/mzupan/tech-resume (`references/cover-letter.md`, MIT License,
`licenses/TECH_RESUME_MIT.txt`).

## Simple Icons

Brand logos in the Links section come from the `simple-icons` package
(https://simpleicons.org), released under CC0 1.0. Brand names and logos remain
trademarks of their respective owners.

## React Bits

The landing page uses two components from React Bits (https://reactbits.dev):
GhostFibers and ElectricLogo, in their
JS + CSS variants under `src/components/reactbits/`. Changes from the published code
are marked "Resumetrics:" in the files. React Bits is distributed under the MIT
License with the Commons Clause (https://github.com/DavidHDev/react-bits).

## Job board logos

The job board icons in `public/boards/` are the boards' own site icons, shown only
to identify where a posting comes from. They remain trademarks of their owners.
