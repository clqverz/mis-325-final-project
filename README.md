# PassPlan

A study planner for the whole CPA exam journey. It builds a daily schedule for each section, adjusts when you fall behind, and checks every planned exam against your credit window. Made for MIS325.

**Built with:** Next.js, TypeScript, Tailwind, Supabase (login and database), Vercel.

## Run it locally

```powershell
npm.cmd install
npm.cmd run dev
```

Then open http://localhost:3000. Without Supabase settings, the local version skips login and saves to your browser.

Run the planning-rule tests with `npm.cmd test`.

## Connect Supabase

1. In the SQL Editor, run `supabase/schema.sql`, then `supabase/seed.sql`.
2. Under Authentication > Sign In / Providers > Email, turn off **Confirm email**.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key.

## Deploy on Vercel

Import the GitHub repository with the Next.js preset and add these environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `ANTHROPIC_API_KEY` (optional, for the AI weekly tip; without it, the app shows a built-in tip)

Once a day, Vercel calls `/api/keep-alive`, which reads from the database so the free Supabase project isn't paused.

## How it works

| File | What it decides |
|---|---|
| `src/lib/schedule.ts` | Splits study hours by topic weight across available days |
| `src/lib/progress.ts` | Pace, weak areas, streaks, and what's left to study |
| `src/lib/creditWindow.ts` | Window dates, expired credit, and green/yellow/red status |
| `src/lib/examDates.ts` | When each section is offered and when scores come out |

Status is based on when a score should be **released**, not the exam day, because Washington counts a section as passed on its release date (WAC 4-30-062).

## Reference data

Exam dates, topic weights and state rules are in `src/data/reference.json`. After editing it, run `node scripts/make-seed.mjs` and run `supabase/seed.sql` again.

- **Topic weights** are the midpoints of the ranges in the AICPA blueprints effective January 1, 2027.
- **State rules** cover WA and CA (official sources) and NY and OR (NASBA). Other states start at 30 months and ask the user to confirm.
- **Exam windows and score releases** are AICPA target dates through June 2028 and can change.
