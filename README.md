# Pantnagar Campus App

**A digital university: the extension of a campus that lives on the phone.** Students and alumni of Pantnagar study, find each other, buy and sell, get around and get things done in one place. Teachers and staff can join too.

**Open it: [pantnagar-io.github.io/Campus-App](https://pantnagar-io.github.io/Campus-App/)** · free for students and alumni · installs from the browser on Android and iPhone

Built by students at Pantnagar, Uttarakhand. It is an independent project, not an official service of the university.

## Why

A campus runs on dozens of chat groups. Notices get lost, a good question never reaches the person who could answer it, and the link breaks on the day of the degree. The knowledge is there. What is missing is a short way between the people who have it and the people who need it.

## The idea: two ideas in one app

| | What it asks | What it brings |
| --- | --- | --- |
| **Mission Latency** | How long does it take from a problem to the person who can help? | Students, teachers and alumni in one web. Alumni who went on to study and alumni who went to work both stay in it, and bring real problems back to the campus. |
| **CME Labs** (Campus to Market Engine) | Why does a student meet the market only after the degree? | Small businesses bring real work. Student teams do it, guided by mentors, and each batch mentors the next. |

Together they make the loop a university needs: **learn, ask, build, earn, and come back to help.** The Campus App is where that loop happens. The full thinking, and how much of it exists today: [docs/vision.md](docs/vision.md).

## What works today

| | |
| --- | --- |
| **Study** | Exam dates by course code, complete guides with a daily plan, flashcards, practice tests and mind maps, course outlines and old papers given by students |
| **People** | Hostel and class groups, private messages, people's pages, colleges and departments, one discussion feed for students and alumni |
| **Market** | Sell a thing, a skill or a service; say what you want made and receive offers; menus and prices of campus shops, with an order list to read out on a call |
| **Getting around** | Ask for a tuk-tuk and see it come, a page for its drivers, the campus in 3D, live weather |
| **Daily needs** | Links for fees, documents and the library, hostel and emergency numbers, gyms near campus, notices, alerts on the phone |
| **Safety** | Report and block, a warning before something private is sent, held posts, a student team that answers |

## What is a demo or a plan

We say this plainly in the app too, under **What is real**.

- **Demo, on one phone only:** no dues, problem reports, tree tags, food waste, water reuse, bicycle lending. No university office is connected.
- **Example:** the conversations under **Ask a senior** show how a question could become work. They are written as examples; the results they link to are real.
- **Plan, not built yet:** CME Labs projects with businesses, a measure of value given and received, official notices from a university, a second campus.

## Repository

| Path | What it is |
| --- | --- |
| [`campus/app/`](campus/app) | **The Campus App**: plain JavaScript, no framework, opens without internet. [docs/app.md](docs/app.md) |
| [`campus/app/guides/`](campus/app/guides) | Study guides, one text file for each course |
| [`supabase/`](supabase) | The database: tables, access rules, phone alerts. [docs/database.md](docs/database.md) |
| [`campus/tuktuk/`](campus/tuktuk) | Tuk-tuk rides. [docs/tuktuk.md](docs/tuktuk.md) |
| [`campus/`](campus), [`twin/`](twin), [`apps/web/`](apps/web) | The campus in 3D, its data pipeline (Rust) and its next viewer. [docs/campus-3d.md](docs/campus-3d.md) |
| [`tools/`](tools) | Builds the site, the guides and the map data; the tests |
| [`docs/`](docs/README.md) | Everything explained, with a list of what to read first |

## Run it

You need [Node.js](https://nodejs.org) 24 or later. The app itself has no dependencies to install.

```bash
git clone https://github.com/Pantnagar-io/Campus-App.git
cd Campus-App
node tools/make_site.mjs            # builds site/
node tools/serve.mjs                # then open http://localhost:8080/site/app/
node --test tools/*.test.mjs        # the tests
```

A copy made this way still talks to the live database, so use it with care: what you post there, everybody sees. To run your own, see [docs/database.md](docs/database.md).

Every change to the app on `main` is tested and published by [`pages.yml`](.github/workflows/pages.yml).

## Two addresses

The app first lived at `teerthasrirathod.github.io/gbpuat-pantnagar-digital-twin/app/`. Links, QR codes and installed apps still use that address, so **both must keep working**. How: [docs/app.md](docs/app.md#two-addresses).

## Help build it

Students, alumni and teachers are welcome, with or without code: proofread a guide, correct a phone number, add a course outline, fix a bug. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

Questions: teerthasrirathodbanoth@gmail.com · [Privacy](https://pantnagar-io.github.io/Campus-App/privacy.html) · [Terms](https://pantnagar-io.github.io/Campus-App/terms.html)
