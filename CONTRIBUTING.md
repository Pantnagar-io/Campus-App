# Contributing

The Campus App is a digital university that its own people build ([why](docs/vision.md)). You do not need to write code to help.

## Without code

- **Proofread a study guide.** Open a course in the app: the button is under it. Your name stands under what you approve.
- **Give a course outline or an old paper**, under Study. A clear photo is enough. It becomes a guide for the whole class: [how](campus/app/guides/README.md).
- **Correct a fact**: a phone number, a shop's price, a missing branch. Use Feedback in the app, or open an issue.
- **Correct the map**: see below.

## With code

1. Read [docs/app.md](docs/app.md), and [docs/database.md](docs/database.md) if you touch what is stored.
2. Make a branch and keep one pull request to one thing.
3. Run `node --test tools/*.test.mjs` and `node tools/make_site.mjs`, and open `site/app/` on a phone-sized screen, light and dark.
4. Say in the pull request what a person will notice.

| Area | Where |
| --- | --- |
| The Campus App | `campus/app`, `tools/app_site.mjs`, tests in `tools/app.test.mjs` |
| Study guides | `campus/app/guides`, `tools/guides.mjs` |
| Database and alerts | `supabase` |
| Tuk-tuk rides | `campus/tuktuk`, `campus/app/rideowner.js`, `tools/tuktuk_site.mjs`; try them with `node tools/ride_preview.mjs` |
| 3D campus and street view | `campus/js/campus.js` |
| "Try an idea" planning | `campus/js/plan.js`, `twin/sim/src` (Rust, also built to WebAssembly) |
| Map data pipeline | `twin/src` (Rust) |
| Next 3D viewer | `apps/web` |

**What we hold to**

- **Simple first.** One main action on a screen, plain words, readable on a cheap phone in the sun.
- **Honest.** Say what is a demo. Never promise something the app does not do.
- **Private by default.** Store as little as possible, and decide access in the database. Women's ID cards and private messages are not for the team to open.
- **Light.** It must open quickly on a slow connection, and open at all without one.
- **Say where facts come from**, and leave out what you could not check.
- **Both addresses keep working** after every publish: [docs/app.md](docs/app.md#two-addresses).
- Never commit a password, a secret key or anybody's personal data.

## The campus in 3D

### Scenarios

Made something in the Sandbox? Save the scenario file and add it to [`scenarios/`](scenarios/README.md) in a pull request. The `sandbox` workflow evaluates it, so reviewers see its numbers without opening it.

### Corrections to the map

Most of the base data comes from open sources, and fixing the source fixes the twin for everyone:

- **Buildings, roads, names, ponds**: edit [OpenStreetMap](https://www.openstreetmap.org/#map=15/29.0205/79.4935). The twin picks up changes on the next `twin fetch osm` and `twin build`.
- **What exists on the ground** (real Wi-Fi access points, street lights, bins, trees): map them in the Sandbox with status **Existing** and share the scenario file. Surveyed layers can become part of the base model.
- **Wrong building type or height**: open an issue with the building's location (the card's map link) and what it should be.

### Build it

```bash
rustup target add wasm32-unknown-unknown   # once
cd twin
cargo build --release
./target/release/twin sim-pack             # engine + examples for the page
./target/release/twin bundle               # single-file GBPUAT-Campus-3D.html
./target/release/twin serve 8090           # then open http://localhost:8090/
```

Without Rust, `node tools/bundle_campus.mjs` rebuilds the single page after a change in `campus/js`.

- Keep the viewer offline-capable: data as scripts, no network calls at run time. (Exceptions: live weather, and the shops.)
- Keep rendering light (merged geometry, levels of detail, render on demand); the target machine has integrated graphics.
- Rust dependencies must be pure Rust (the Windows GNU toolchain here has no C compiler).
- New model? Document its equations and limits in `docs/sandbox.md` and the catalogue's `models` text, which also goes into every report.
- Say where numbers come from. Indicative values (rates, occupancy) must be editable and labelled as indicative.
