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
- **Cookie section and consent banner** – a plain-language cookie policy with a table of what is stored, plus a banner and preferences dialog (necessary / analytics / marketing). Optional categories are off by default, and the choice is remembered for 12 months in `localStorage` under `openinv-consent`. Other scripts can listen for the `openinv:consent` event.

Technical notes:

- Plain HTML, CSS and a little JavaScript. No build step and no third-party requests: the Inter font is self-hosted in `assets/fonts/`.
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

## Roadmap

- [x] Lead-funnel landing page with copyright/legal and cookie sections
- [ ] Mod link index with source attribution
- [ ] Meme and audio search
- [ ] Copyright check for video and audio clips
- [ ] Accuracy and sourcing pass across all results

## Contributing

Ideas, issues and pull requests are welcome. If you have a game, a mod source or a meme/audio library you think OpenInv should cover, open an issue and tell us about it.

## Credits

The landing page's lead-funnel layout is OpenInv's own design, inspired by conversion-focused pages in the [MotionSites](https://motionsites.ai) library. The Inter typeface is used under the SIL Open Font License (see `assets/fonts/Inter-LICENSE.txt`).

## License

Released under the [MIT License](LICENSE).
