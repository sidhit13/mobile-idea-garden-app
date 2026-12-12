# My Idea Garden

## The App

- **Vision:** A mobile idea journal that replaces a physical notebook. Capture an idea (a coding project, creative writing, something for a class) in a few seconds wherever it comes up, label it with your own tags, and grow it over time: each idea is a plant that grows as you add to it. For anyone working on creative projects.
- **Platform:** A mobile-friendly web app at https://mobile-idea-garden.vercel.app, also wrapped as an iPhone app with Capacitor and installed from Xcode.
- **Where it stands:** Quick capture, tags, the garden, waterings, photos, the Doodle tab, search, AI next-step suggestions, editing and deleting, email-and-password accounts that sync across devices (with Change password, Forgot password, and Delete account), a backup file on the Account tab, a privacy policy, and the iPhone app with its icon, launch screen, and haptics. What's next is in `PLAN.md`.

## Stack

- **Vite + TypeScript**, no framework. Screens are drawn with plain DOM code in `src/app.ts` and picked by the hash in the address: `#/`, `#/plant`, `#/idea/<id>`, `#/garden`, `#/doodle`, `#/help`, `#/backup`, `#/search?q=`, `#/account`.
- **Supabase** for sign-in and storage: the `journals` table (one row per account, protected by row-level security) and the `delete_my_account` function (`supabase/delete-my-account.sql`). The settings `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` live in `.env.local` (not in Git) and in Vercel's environment variables. The publishable key is meant to be public; a secret key never goes in the app.
- **Vercel** hosts the site and `api/suggest.ts`, which asks Gemini (Flash-Lite, free tier) for suggestions. The Gemini key lives only in Vercel's environment variables. The function also accepts requests from the iPhone app (`capacitor://localhost`).
- **Capacitor 9** iPhone app in `ios/` (app ID `io.github.sidhit13.ideagarden`), with the Splash Screen and Haptics plugins. It's signed with a free Personal Team, so it must be reinstalled from Xcode every 7 days.
- **Fonts:** headings use Nunito, bundled with the app (`@fontsource-variable/nunito`) so nothing loads from Google.
- **On the device:** localStorage keys `idea-journal:v3` (the garden), `idea-journal:doodle`, `idea-journal:synced-account`, and `idea-journal:help-seen`.

## Run, Test, Deploy

- Install: `npm install` (Node 20 or newer).
- Run locally: `npm run dev`.
- Unit tests: `npm test` (Vitest).
- End-to-end checks: `npm run test:e2e` (Playwright in WebKit: a scripted user on a local copy without accounts, plus a live sign-in check). Run `npx playwright install webkit` once first. Each run uses one free Gemini request.
- Screenshot checks: `npm run test:screenshots`. Approved pictures live in `e2e/approved-screenshots/`. Update them with `-- --update-snapshots` only after looking at the difference pictures and confirming the change is intended.
- Build: `npm run build`.
- iPhone app: `npm run ios`, then `npx cap open ios`, pick the phone, and press Run.
- Publish: `npx vercel@66.6.0 deploy --prod --yes`. The first deploy from a fresh folder asks which Vercel project to link.

## Keeping PLAN.md

`PLAN.md` is the project's running plan and history. Claude keeps it current: read it at the start of a session, and update it whenever something changes, before committing.

- **The app:** what it does, who it's for, and why.
- **Done:** features that work, newest last, one line each.
- **Next:** what to build next, in order.
- **Decisions:** each significant choice, with the reason and the alternatives considered, in the owner's own terms.
- **Problems:** bugs that took real effort, what caused them, and how they were fixed.

Keep entries short and dated. Don't invent progress or reasons; if a reason is unclear, ask.

## Working Together

- **Collaboration style:** Conversational. Claude does the coding; the owner guides direction and reviews results.
- **Standing corrections:**
  - The owner says what done looks like before asking for a change. Use that as the feature's finish line; if a request comes without one, ask for it before building.
- **Explaining:** When a new feature is built, explain how it works, so the owner can explain it too. Each time, ask a few questions, including ones that connect the feature to what the owner is studying.
- **What Claude may do without asking:** run tests to check that features work. Keep the owner in the loop on everything else, especially installing packages, changing outside services (Supabase, Vercel, Google), and publishing. The usual rhythm: the owner tries a change, then says "commit and push," then "publish."
- **Files outside the project:** ask before reading or changing anything outside this folder, or in Google Drive.
- **Accounts and passwords:** the owner creates accounts and types passwords; Claude never does either on the live site.
- **Secrets:** never put the Gemini key, or any secret, in chat or in files.
- **Finishing a feature:** check what you can yourself, then give the owner one quick thing to try in the app and wait for what they saw. A feature isn't done, in `PLAN.md` or in a commit message, until they've tried it.

## Conventions

- **Privacy promises:** `public/privacy.html` says what the app collects and sends. When a feature changes that, update the policy in the same change. `src/privacyPromises.test.ts` checks the code still keeps its promises.
- **Tests:** test what users do (does saving survive a restart, does a bad input get refused). When fixing a bug, add a test that would have caught it. Build and run the tests before committing.
- **Every screen state:** handle loading, empty, populated, and error states, and give visible feedback for every action.
- **Code:** standard formatting, descriptive names, no dead code, and fix warnings at their cause instead of hiding them.
- **Git:** commit when something works and the owner has tried it, with a message that says why, then push right away. Never force-push, rewrite history, or commit secrets or build output.
