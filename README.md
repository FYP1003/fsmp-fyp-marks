# Nutrition FYP2 Marks (NN00306)

Marks collection app for NN00306 Research Project II, Nutrition Programme, FSMP UMS.
Supervisor, Examiner 1, Examiner 2 (and Examiner 3 when appointed) key in rubric marks; the coordinator sees progress live, moderates, compiles and fills the official KOMPILASI master workbook.

## Hosting (GitHub Pages)

Live at https://fyp1003.github.io/fsmp-fyp-marks/ from the `docs/` folder of the `main` branch of github.com/FYP1003/fsmp-fyp-marks (GitHub account owned by the FYP mailbox).

To update: `npm run build`, then `rm -rf docs && cp -r dist docs && touch docs/.nojekyll`, commit and push to `main`. The page updates within a minute. The Supabase URL and publishable key are read from `.env` at build time (the publishable key is safe to publish; access is controlled by row-level security).

## Supabase (already set up)

Project `dokrdkuhyoivqxquxojb`, owned by fyp_nutrition@ums.edu.my.
- Tables: profiles, students, assessments, notifs, settings, invites, assessment_log.
- Row-level security: lecturers can only write marks for students they are assigned to, in the role assigned; submitted marks are locked; the due date is enforced server-side; only coordinators can unlock, change roles, or see the audit log.
- Edge function `admin-users`: coordinator-only account creation, password reset, role change, deletion.
- One manual setting worth turning on in the dashboard: Authentication, Passwords, Leaked password protection.

## Coordinator handover

1. Give the new coordinator access to the FYP mailbox (Supabase and the GitHub account FYP1003 log in with it).
2. In the app, Lecturers: Make coordinator on their personal account; Remove coordinator from the outgoing one.
3. Marks, lecturers, rubric and the audit log stay as they are.

## Development

```
npm install
cp .env.example .env     # fill VITE_SUPABASE_KEY with the publishable key
npm run dev              # local preview
npm test                 # engine regression tests against the September app's calculations
npm run build            # output in dist/
```

Source layout: `src/engine` (rubric and calculation, pure functions), `src/store` (Supabase, realtime, saves), `src/views` (screens), `src/export` (Excel: simple compilation, full marks, student template, master workbook fill).
