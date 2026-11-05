# Barbara C. Harris Scholars Portal

Web portal for the Episcopal Diocese of Long Island's Barbara C. Harris Scholars Program for Truth and Reparations. Students apply, counselors and recommenders upload materials, and the committee reads, scores and ranks in one place. The full plan, decisions and tracker live in the plan document (see the project handoff note).

**Status (November 5, 2026):** step 2 groundwork. Nothing is deployed. Nothing sends email. No database is connected.

## What exists

- `src/styles/tokens.css`: the Calm palette as the only source of color. Do not use raw hex values elsewhere.
- `src/components/`: shared pieces (header, deadline banner, status badge, progress bar, checklist, buttons, tabs, score buttons, file upload, draft marker).
- `src/pages/`: public pages (home, eligibility, key dates, FAQ, past recipients, contact), a sign-in screen, a sample student dashboard at `/apply`, and an internal component gallery at `/gallery`.
- `supabase/migrations/`: draft tables and access rules. `0001_core.sql` is tested locally; `0002_storage.sql` is not.
- `supabase/seed.sql`: the 2027 cycle and the two rubrics, from the plan document's summary. Check against the rubric PDFs.
- `supabase/tests/rls.test.mjs`: signs in as each role and checks what each can and cannot see.

## Commands

```
npm install
npm run dev        # local preview
npm run build      # typecheck and build
npm run test:rls   # access-rule tests (in-process Postgres, no accounts needed)
```

## Rules for this codebase

- **Wording that is not approved is marked** with the `DraftNote` component. Before launch, search for `DraftNote`: every use must be resolved or removed.
- **Status is never color alone.** Every status shows an icon and words.
- **Touch targets are at least 44 px.** Form-field and button outlines use `--muted` so they clear 3:1 contrast; `--line` is for decoration only.
- **Fonts are self-hosted** (Inter, Source Serif 4) so a student's visit is not sent to a third party.
- **The database enforces who sees what.** A new table gets row-level security and a test in `rls.test.mjs` in the same change.
- **Letters are never visible to students.** Students see only whether each has arrived.

## Not built yet

Real sign-in, saving applications, uploads, reminder emails, chair and reviewer screens, printing, round two, recipients. See the build sequence in the plan document.

## Accounts

The diocese should own the hosting, database and email accounts. Until the owner and domain are decided (open decision 10), keep secrets out of the repository: copy `.env.example` to `.env`, which is ignored by git.
