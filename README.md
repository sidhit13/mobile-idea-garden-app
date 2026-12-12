# Mobile Idea Garden

Mobile Idea Garden is an idea journal for your phone. It's for people whose ideas for projects, stories, songs, or classes come at moments when there's no time to write them down properly. You save an idea in a few seconds and label it with your own tags. Each idea grows as a plant in a small garden, and adding to it waters the plant.

<img src="Homescreen.png" alt="The Completed screen: a garden of planter boxes labeled Unsorted, App ideas, Book ideas, and Crafts, each with a fully grown plant, under a sky with willow trees, clouds, and a bird" width="300">

## Try it

Open https://mobile-idea-garden.vercel.app on a phone and create an account with an email and password. Your garden is saved to that account, so it shows on any device you sign in from. To use it like an app on an iPhone, tap Share in Safari, then Add to Home Screen.

## Run it from the code

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the `Local` address it prints. Run without settings, the app skips sign-in and saves ideas in that browser only. To use accounts, copy `.env.example` to `.env.local` and fill in your own Supabase project's values.

Run the tests:

```bash
npm test
```

[SETUP.md](SETUP.md) covers the rest: accounts, AI suggestions, deploying, the browser tests, and the iPhone app. AI suggestions work only on a deployed copy, not under `npm run dev`.

## Built with

- TypeScript and [Vite](https://vite.dev), with no UI framework
- [Supabase](https://supabase.com) for accounts and saved gardens
- Google's Gemini API, through a [Vercel](https://vercel.com) Function, for suggested next steps
- [Capacitor](https://capacitorjs.com) for the iPhone app
- [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev) for tests

## How it was made

I built this app by directing [Claude Code](https://claude.com/claude-code): I decided what to build and tried each change, and Claude wrote the code. The [`ai-logs`](ai-logs/) folder is the record of how, with the session logs cleaned before publication.
