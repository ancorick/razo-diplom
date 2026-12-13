# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Vite + React + TypeScript + Tailwind CSS v4 + React Router. Chosen because the backend and database come next; all data access goes through `src/api/` so mocks can be swapped for real HTTP calls without touching pages.

## Users

- **Candidate (кандидат):** a job seeker — often able to work in several stacks — checking a CV against any vacancy: one from the catalogue, a link from any job site, or pasted text. Uploads a CV (PDF/DOCX/TXT), optionally a cover letter, wants to know how well it fits, what to fix, and which other roles fit better. Can apply (catalogue) or join the talent base so recruiters find them.
- **HR (рекрутер):** screens incoming applications with a 0–100 fit score; also pastes a vacancy link found on any platform, drops several CVs and gets a ranking; sees people from the talent base who previously checked their CV against similar roles.
- **Admin (администратор):** manages the vacancy catalogue (with categories), users, and usage statistics: most-checked vacancies, checks per day, vacancy sources, and requested vacancies missing from the catalogue, which can be added in one click.

## Product Purpose

Graduation project (ВКР / курсовая): «Разработка веб-системы для анализа соответствия резюме и сопроводительных писем кандидатов требованиям вакансий с использованием искусственного интеллекта». Success = during the defense the commission can walk the full path candidate → HR → admin and understand how the AI score is formed.

## Positioning

The score is explainable: every number is broken down into criteria (key skills, extra skills, experience, education, structure, cover letter), matched and missing skills are shown explicitly, and the candidate gets concrete edits before submitting rather than after a rejection.

## Operating Context

- Phase 1 (current): frontend only, Russian UI. "AI" analysis is simulated client-side by a deterministic keyword/heuristic scorer over the real text of the uploaded CV and cover letter. Data persists in localStorage.
- Phase 2: backend + database + real LLM analysis behind the same `src/api/` contract.
- No authentication yet: roles are switched in the header and labelled as demo mode.

## Capabilities and Constraints

- Catalogue of ~20 roles across categories (Frontend, Backend, Mobile, Data и ML, QA, DevOps, Дизайн, Аналитика, Менеджмент); any other vacancy comes in by link or pasted text and is parsed with a skill dictionary.
- Vacancy-by-link is served by a Vite dev-server middleware in phase 1 (SSRF-protected); the static build falls back to pasted text.
- Score range 0–100. Score bands must always carry a text label, not colour alone.
- Language: Russian throughout. Fonts must support Cyrillic.

## Brand Commitments

- Name: **CV Match**.
- Visual direction pinned by the user on 2026-12-13 (reference: `assets/main-design.mp4`, frame in `.impeccable/reference/main-design-frame.png`): indigo → lilac → peach light field, deep indigo band for page titles, white 20px cards, frosted-glass chrome, pill controls, pastel metric tiles, sand AI-advice card with a gradient spark disc. Onest only. Light and dark themes (dark = same world at night). Supersedes the earlier flat blue/green + Unbounded direction.

## Evidence on Hand

None. All candidates, vacancies and statistics are synthetic demo data and must be labelled as such; no invented customers, testimonials or accuracy claims.

## Product Principles

1. Explain every score; never show a bare number.
2. Help the candidate improve before submitting, not judge them after.
3. HR sees the most relevant applicants first and can verify the AI's reasoning.
4. Keep the data layer swappable for the upcoming backend.

## Accessibility & Inclusion

WCAG 2.2 AA: keyboard operation, visible focus, 4.5:1 text contrast, labelled form fields, reduced-motion support.
