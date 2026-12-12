# Mobile Idea Garden: setup in detail

A mobile idea journal: capture an idea in a few seconds, tag it, and find it later. Ideas are saved in the browser on the device you use.

## Install

Needs [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
```

## Run

```bash
npm run dev
```

Open the `Local` address on your computer. To try it on a phone on the same Wi-Fi, open the `Network` address it prints.

## Test

```bash
npm test
```

### Scripted end-to-end user

`npm run test:e2e` runs two checks in an iPhone-sized Safari (WebKit):

- **The scripted user** opens a local copy of the app, built without accounts so no password is needed, as a new visitor, and goes from planting an idea with a new tag, through adding a photo and getting real AI suggestions (passed to the live site's Gemini function), to marking it complete and reopening the app. It checks each step and the saved data, and leaves a screenshot of every step, the suggestions, and the final saved data in `e2e-results/`. Each run uses one free Gemini request.
- **The live sign-in check** opens the live site and confirms it starts at sign-in and that a made-up email gets Supabase's "don't match" answer, which shows it reaches the accounts service without using a real account. Set `E2E_URL` to point it at another address.

Install the browser once, then run them:

```bash
npx playwright install webkit
```

```bash
npm run test:e2e
```

### Screenshot checks

These photograph adding an idea and marking it complete, at 320, 375, and 430px wide in light and dark mode, on a local build with the same sample garden and a fixed date each time. Each picture is compared with the approved one in `e2e/approved-screenshots/`; any that changed fail the run, and a picture of the difference is saved in `e2e-results/screenshots/`. Every run also writes `e2e-results/screenshot-gallery.html`, one page with all the approved pictures.

```bash
npm run test:screenshots
```

After an intended visual change, look at the new pictures, then approve them:

```bash
npm run test:screenshots -- --update-snapshots
```

## Build

```bash
npm run build
```

The finished site goes in `dist/`.

## Deploy

The app is hosted on Vercel at https://mobile-idea-garden.vercel.app. To publish the current version, sign in to Vercel once on this computer, link this folder to the project, then deploy:

```bash
npx vercel@66.6.0 login
```

```bash
npx vercel@66.6.0 link --project mobile-idea-garden
```

```bash
npx vercel@66.6.0 deploy --prod
```

Vercel builds the app with `npm run build` (set in `vercel.json`). The sign-in is saved in Vercel's own settings on the computer, not in this project, and the `.vercel/` folder that linking creates stays out of git.

### Accounts

People sign in with an email and password, and each account's garden (ideas, tags, photos, and doodle) is saved in [Supabase](https://supabase.com) so it shows on any device. The app needs two public settings, which are built into the app and safe to share; the database's security rules are what protect each account's ideas. For running locally, copy `.env.example` to `.env.local` (git ignores it) and fill them in:

```
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<the project's publishable key>
```

On Vercel, the same two are Environment Variables for Production. Without them the app runs as before, saving ideas on the device only (the screenshot checks build it that way).

The Supabase project needs a `journals` table with row-level security, set up once in its SQL Editor:

```sql
create table public.journals (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  journal jsonb not null,
  doodle text,
  updated_at timestamptz not null default now()
);
alter table public.journals enable row level security;
create policy "Read own garden" on public.journals for select to authenticated using ((select auth.uid()) = user_id);
create policy "Save own garden" on public.journals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own garden" on public.journals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.journals to authenticated;
```

Email confirmation is turned off (Authentication, Sign In / Providers, Email), because the free plan sends only a few emails an hour.

### iPhone app

The iPhone app wraps the same web app with [Capacitor](https://capacitorjs.com). It needs Xcode. Build the web app and copy it into the iOS project, then open it in Xcode:

```bash
npm run ios
```

```bash
npx cap open ios
```

In Xcode, choose your Personal Team under Signing & Capabilities, pick your iPhone at the top, and press Run. With a free Apple ID the app works for 7 days before it needs reinstalling from Xcode. Inside the app, AI suggestions go to the live site's function.

### AI suggestions

Suggest next steps runs through the Vercel Function in `api/suggest.ts`, which needs a Gemini API key from https://aistudio.google.com/apikey. Add it in Vercel under the project's Settings, Environment Variables, as a sensitive Production variable named `GEMINI_API_KEY`, then deploy again. Never put the key in this project. The button only works on the published site, because `npm run dev` doesn't run the function.
