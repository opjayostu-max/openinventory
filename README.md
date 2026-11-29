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

The site is a single static page (`index.html`) with a real-time WebGL hero: the page is cut into thick smoked-glass shards that tilt toward your cursor, lift and glow under the pointer, and shatter to reveal a short "what OpenInv does" view. It respects `prefers-reduced-motion` and falls back to a plain, accessible HTML page when WebGL is unavailable.

- Built with plain HTML, CSS and JavaScript plus [three.js](https://threejs.org/) 0.169.0 (loaded from jsDelivr). No build step.
- Works on desktop and mobile; the shard layout rotates to a portrait arrangement on phones.
- Live at: https://opjayostu-max.github.io/openinventory/

### Run it locally

```bash
git clone https://github.com/opjayostu-max/openinventory.git
cd openinventory
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works. Opening `index.html` straight from disk will not load the ES module imports in most browsers, so use a local server.

## Roadmap

- [x] Landing page with the glass-shard hero
- [ ] Mod link index with source attribution
- [ ] Meme and audio search
- [ ] Copyright check for video and audio clips
- [ ] Accuracy and sourcing pass across all results

## Contributing

Ideas, issues and pull requests are welcome. If you have a game, a mod source or a meme/audio library you think OpenInv should cover, open an issue and tell us about it.

## Credits

The landing page's visual theme is based on the "Facet — Designed in glass" hero prompt from [MotionSites](https://motionsites.ai), rebuilt here with OpenInv's own content.

## License

Released under the [MIT License](LICENSE).
