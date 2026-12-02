# OpenInv

**One place for gamers, editors, creators and everyday users, built to make life easier.**

Welcome to the OpenInv project. Creators lose hours hopping between tabs: checking whether a clip is safe to post, hunting for the right meme template, digging up a sound effect, tracking down a mod. OpenInv brings those jobs together in a single, accurate inventory.

> **Status:** OpenInv is in active development. The landing page in this repository is live; the tools it describes are being built.

## What OpenInv is for

| For | What you get |
| --- | --- |
| **Editors** | Check video and audio for possible copyright problems before you publish, and find sounds and clips without leaving one search box. |
| **Creators** | Look up memes and audio quickly, with the source and licence details beside each result. |
| **Gamers** | Every mod link for the games you play, collected in one place and pointing at the original source. |
| **Users** | One simple, fast interface instead of ten different sites. |

## Features

- **Video copyright checking** – scan a video or audio clip and see whether it could trigger a claim, so you find out before you post.
- **Meme search** – find the template or clip you have in mind from a single search.
- **Audio search** – look up sounds, effects and music by what they are for, with licence information next to every result.
- **Game mod links** – all mod links for your games in one place, each linking to its original source.
- **Built for accuracy** – every result shows where it came from, so you can verify it before you rely on it.

## The website

The site is a single static page (`index.html`) laid out as a lead funnel: a hero that explains the idea and shows the search → check → verify funnel, then who it's for, the features, how it works, an FAQ and a final call to action. It also includes:

- **Copyright & legal section** – copyright notice, third-party content and trademarks, a disclaimer for the planned copyright check, links to other sites, how to report a copyright concern, and the no-warranty terms.
- **Terms & Conditions modal** – user agreement covering informational-aid disclaimers, third-party content, acceptable use, limitation of liability, and indemnification.
- **Sign in & Create account (Supabase Auth)** – email/password sign in, registration (requiring acceptance of Terms & Conditions with a recorded `terms_accepted_at` timestamp in `user_metadata`), and password reset.
- **Cookie section and consent banner** – a plain-language cookie policy with a table of what is stored, plus a banner and preferences dialog (necessary / analytics / marketing). Optional categories are off by default, and the choice is remembered for 12 months in `localStorage` under `openinv-consent`. Other scripts can listen for the `openinv:consent` event.

Technical notes:

- Plain HTML, CSS and a little JavaScript. No build step; the Inter font is self-hosted in `assets/fonts/`, and Supabase JS v2 is self-hosted in `assets/js/` and only loaded when someone opens Sign in / Create account, so the first load stays light on low-end phones.
- To enable live accounts, replace `YOUR_SUPABASE_URL` and `YOUR_SUPABASE_ANON_KEY` in `index.html` with your Supabase project's URL and anon public key, and add `https://opjayostu-max.github.io/openinventory/` to **Authentication → URL Configuration** in Supabase.
- Free-account section and a once-per-14-days prompt (`openinv-prompt` in local storage), mobile sign-in buttons in the header and hero, and lite mode for low-end phones.
- Responsive, keyboard accessible, and respects `prefers-reduced-motion`.
- Live at: https://opjayostu-max.github.io/openinventory/ (enable it under **Settings → Pages**: deploy from `main`, root folder).

### Run it locally

```bash
git clone https://github.com/opjayostu-max/openinventory.git
cd openinventory
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works, and you can also open `index.html` directly in a browser.

### Meme Engine (`memes.html`) & Database Migration

`memes.html` is gated behind the existing Supabase authentication session and provides:
- **Discovery** across real public providers (`api.imgflip.com/get_memes`, `api.memegen.link/templates/` MIT, and SFW feeds from `meme-api.com`), plus optional **GIPHY** discovery proxied through `api/memes.js`.
- **Browser Meme Studio** (client-side `<canvas>` editor for local image uploads and CORS-enabled templates; uploaded images stay in the browser and are never sent to third-party servers).
- **Saved Memes** persisted per user in `public.saved_memes` with Row Level Security.

#### Required setup for optional GIPHY & Saved Memes

1. **Optional GIPHY integration (Vercel):** In Vercel **Project Settings → Environment Variables**, add `GIPHY_API_KEY` (server-side only; used by `api/memes.js`, which also verifies the caller's Supabase Bearer token). Without `GIPHY_API_KEY`, `api/memes.js` returns `503` and `memes.html` displays a configuration notice while continuing to serve Imgflip, Memegen, and Meme API results.
2. **Database migration (required for My Saved Memes):** Apply `supabase/migrations/001_create_saved_memes.sql` before users save favourites:
   - Open your Supabase project → **SQL Editor**, paste the contents of `supabase/migrations/001_create_saved_memes.sql`, and run it; **or**
   - Run `supabase db push` with the Supabase CLI linked to your project.
3. **Auth Redirect URLs:** In Supabase **Authentication → URL Configuration**, ensure your Vercel or local URL (for example `https://openinventory-delta.vercel.app/`) is listed.

### Supabase Auth setup (required for live accounts)

The sign-in and sign-up UI is wired to Supabase Auth. Until you add your keys, the forms show an informational notice and no network calls are made.

1. Create a free project at [supabase.com](https://supabase.com).
2. Go to **Project Settings → API** and copy your **Project URL** and **anon public** key.
3. In `index.html`, find these two lines near the bottom:
   ```js
   var SUPABASE_URL='YOUR_SUPABASE_URL';
   var SUPABASE_ANON_KEY='YOUR_SUPABASE_ANON_KEY';
   ```
   Replace the placeholder strings with your real values.
4. In Supabase go to **Authentication → URL Configuration** and add your site URL to **Redirect URLs**:
   - For GitHub Pages: `https://opjayostu-max.github.io/openinventory/`
   - For local dev: `http://localhost:8000/`
5. Enable **Email** as a provider under **Authentication → Providers**.
6. *(Optional)* Under **Authentication → Email Templates**, customise the confirmation and password-reset emails.

> **Security note:** The anon key is safe to commit — it is designed to be public. Row-level security (RLS) policies in Supabase control what authenticated users can actually read or write.

> **Terms acceptance stored in user metadata:** When a user signs up, `terms_accepted: true`, `terms_version`, and `terms_accepted_at` are written to `auth.users.raw_user_meta_data`. This gives you a timestamped record of consent without a separate database table.

## Roadmap

- [x] Lead-funnel landing page with copyright/legal and cookie sections
- [x] Terms & Conditions modal (liability, indemnification, acceptable use)
- [x] Sign in / Create account / Password reset (Supabase Auth)
- [x] Terms acceptance checkbox on registration with server-side timestamp
- [ ] Supabase keys wired in (replace `YOUR_SUPABASE_URL` and `YOUR_SUPABASE_ANON_KEY` in `index.html`)
- [ ] Mod link index with source attribution
- [ ] Meme and audio search
- [ ] Copyright check for video and audio clips


## Contributing

Ideas, issues and pull requests are welcome. If you have a game, a mod source or a meme/audio library you think OpenInv should cover, open an issue and tell us about it.

## Credits

Smooth scrolling is powered by [Lenis](https://github.com/darkroomengineering/lenis) (MIT, self-hosted in `assets/js/`). The landing page's lead-funnel layout is OpenInv's own design, inspired by conversion-focused pages in the [MotionSites](https://motionsites.ai) library. The Inter typeface is used under the SIL Open Font License (see `assets/fonts/Inter-LICENSE.txt`).

## License

Released under the [MIT License](LICENSE).
