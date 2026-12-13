---
version: 1
slug: "web-src-app-tsx"
primary_target: "web/frontend/src/App.tsx"
related_targets: ["web/frontend/src/pages/Home.tsx","web/frontend/src/pages/Candidate.tsx","web/frontend/src/pages/HrList.tsx","web/frontend/src/pages/HrDetail.tsx","web/frontend/src/pages/HrScreening.tsx","web/frontend/src/pages/HrScreeningResult.tsx","web/frontend/src/pages/HrPool.tsx","web/frontend/src/pages/Admin.tsx"]
---

# Surface brief: CV Match web app (all routes)

Scope: `/` (Persuade), `/candidate`, `/hr`, `/hr/:id`, `/hr/screening`, `/hr/screening/:id`, `/hr/pool`, `/admin` (Operate). Audience and product truth: see PRODUCT.md. Russian UI, light and dark themes, graduation-project demo with synthetic data. Replacement world requested by the user on 2026-12-13; reference frame: `.impeccable/reference/main-design-frame.png` (from `assets/main-design.mp4`). Build path: code-led (the reference is another product's mobile app, a world reference, not a comp of this surface).

## Direction contract

- **THESIS:** The fit score is never a bare number: it always reads against its four bands on a 0–100 track and breaks into weighted criteria, for any vacancy — from the catalogue, a pasted link or pasted text. Refuses the category default of a glowing circular "AI score" ring on a dark neon dashboard.
- **OWN-WORLD:** Indigo-to-lilac-to-peach light field at the top of every page; a deep indigo-violet band carries the page title in white with white stat cards inside it; below it white cards with 20px corners on a pale lavender ground; frosted-glass header, floating glass tab bar on phones; pill filters (active = filled white), status pills with a dot, three pastel metric tiles (lilac, rose-peach, mint-sky), a sand-coloured AI-advice card with a gradient spark disc, pale progress tracks with threshold dots. Onest for everything; tabular figures. Dark theme: the same world at night (indigo-black ground, tinted cards).
- **STORY:** Candidate picks a vacancy from a 20-role catalogue, pastes a link or pastes text; uploads a CV, reads score + criteria + fixes, sees which other catalogue roles fit better, then applies or joins the talent base. HR screens applications, or pastes a vacancy link, drops several CVs and gets a ranking plus matching people from the base. Admin edits the catalogue and sees what people check, including requested roles missing from it.
- **FIRST VIEWPORT:** Home: indigo band with headline «Насколько резюме подходит вакансии — видно до отправки», lead, primary pill «Загрузить резюме» + «Я рекрутер», and a live demo analysis card (score track, pastel tiles, missing skills, AI advice). App pages: band with title, one-line lead and stat tiles, then the task immediately.
- **FORM:** seed: none (pinned) — "в папке assets добавил ui дизайн который надо повторить для моего сайта" (user, with the reference screenshot attached; plan approved with «всё»).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature interaction: score count-up while the marker travels along the banded track and the criteria bars grow in sequence (reduced motion: final state at once). Motion grammar: 150 ms colour/opacity feedback on controls, 500–900 ms ease-out-expo for the score reveal only.
