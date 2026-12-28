# Publishing: from a change to both addresses

A change on `main` that touches the app is live for students a few minutes later. This page describes the checks before that, the settings that make them binding, and a way to keep the older address up to date by itself.

| Part | State |
| --- | --- |
| Checks on every pull request ([`app.yml`](../.github/workflows/app.yml)) | Run as soon as the file is on `main` |
| Rules for `main` that make the checks binding | **Not switched on.** The owner sets them on GitHub: [below](#rules-for-main) |
| Automatic copy to the older address | **Not switched on.** The owner adds one file in the other repository: [below](#the-copy-at-the-older-address) |

## The way of a change

1. Make a branch, change one thing, open a pull request to `main`.
2. **App checks** runs by itself: the tests in `tools/`, the database tests when they exist, a build of the whole site, and a look whether the app, its offline part, the privacy policy, the terms and the delete-account page are in it.
3. Somebody else reads the change and approves it.
4. Merge. The [`pages`](../.github/workflows/pages.yml) workflow tests once more and publishes to `pantnagar-io.github.io/Campus-App/`.
5. The older address gets the same files: by hand today, by itself once the copy below is on.

Passing checks do not say that a screen looks right. Still open `site/app/` on a phone-sized screen before asking for a review.

## Rules for `main`

Written for a team of eight in which the owner sometimes works alone. GitHub does not let anyone approve their own pull request, so one single rule "one approval needed" would lock the owner out on such days. Letting the owner skip that rule would also let them skip the tests, if both were in one ruleset. **So there are two rulesets:** one that nobody can skip, and one that only the owner can.

Where: the repository on GitHub, **Settings → Rules → Rulesets → New ruleset → New branch ruleset**. This costs nothing for a public repository. You need to be an admin of the repository.

First merge `app.yml` and let it run once on a pull request, so that GitHub knows the name "App checks".

### Ruleset 1: `main: tested`, for everyone

| Setting | Value |
| --- | --- |
| Enforcement status | Active |
| Bypass list | **Empty** |
| Target branches | Include default branch |
| Restrict deletions | On |
| Block force pushes | On |
| Require a pull request before merging | On, required approvals **0** |
| Require status checks to pass | On, with **App checks** (source: GitHub Actions) as the only check |
| Require branches to be up to date before merging | On |
| Everything else | Off |

- Add only **App checks**. The `web` and `sandbox` workflows run only when certain files change. If they were required, every other pull request would wait for them forever.
- "Up to date" means that the change was tested together with what is already on `main`. It costs one click on **Update branch** when somebody else merged first. If that becomes a nuisance, turn it off: `pages` tests once more before it publishes.

### Ruleset 2: `main: a second pair of eyes`, the owner may skip it

| Setting | Value |
| --- | --- |
| Enforcement status | Active |
| Bypass list | **Organization admin**, changed from "Always allow" to **For pull requests only** |
| Target branches | Include default branch |
| Require a pull request before merging | On, required approvals **1** |
| Dismiss stale pull request approvals when new commits are pushed | On |
| Require conversation resolution before merging | On |
| Everything else | Off |

- Where both rulesets speak about the same thing, GitHub applies the stricter one: one approval for the team, none for the owner.
- This fits only if the owner alone is an owner of the organisation. Everyone else needs no more than the **Write** role.
- When the owner works alone: open a pull request, wait until App checks is green, then use the option to merge without waiting for the requirements. GitHub notes that the rule was skipped.

### Two settings under Settings → Actions → General

| Setting | Value | Why |
| --- | --- | --- |
| Approval for running fork pull request workflows | Require approval for first-time contributors, or stricter | A stranger's change runs only after one of us has looked at it |
| Allow GitHub Actions to create and approve pull requests | Off | An approval should come from a person |

### Try it once

1. Open a pull request that breaks a test. The merge button must stay blocked, for the owner too. Close it.
2. Open a harmless one from a member's account. It must ask for one approval.
3. As the owner, merge a harmless one without an approval. It must work once the check is green.

From then on nobody pushes straight to `main`, and neither do tools that work in the owner's name. The workflows are not affected: they publish to the branches `gh-pages` and `weather-data`.

**In an emergency**, if the check itself is broken: set ruleset 1 to **Disabled**, merge the repair, set it back to **Active**.

## The copy at the older address

Why there are two addresses: [app.md](app.md#two-addresses). The older one is the folder `gbpuat-pantnagar-digital-twin/` in the repository `teerthasrirathod/teerthasrirathod.github.io`. It must hold the same files as the `gh-pages` branch here.

### Which way

| Way | Secret needed | If something goes wrong | Speed |
| --- | --- | --- | --- |
| **The older repository fetches the files itself, on a schedule** (chosen) | None. `gh-pages` is public, and the job may write only to the repository it runs in | A late or stopped copy; the last good one stays | Usually within an hour of a publish |
| This repository pushes, with a deploy key for that one repository | A private key, stored here | Whoever gets the key can rewrite that whole repository, which also holds the owner's personal site. The key does not expire | At once |
| This repository pushes, with a personal access token | A token of the owner | As above, and more if the token is allowed more. It expires, and then the copy stops | At once |

An hour's delay is a small price for having no key that can leak.

### What the owner sets up

Once, about five minutes, no key and no payment:

1. In `teerthasrirathod/teerthasrirathod.github.io`, add the file `.github/workflows/campus-app.yml` with the text below, on the branch `main`.
2. Open **Actions → campus-app → Run workflow**. It must end green.
3. Open the older address and look at **You** in the app on a phone, to see that you are still logged in.

If that repository ever gets branch rules of its own, they must let this job push to `main`.

```yaml
# Copies the published Pantnagar Campus App from Pantnagar-io/Campus-App (branch gh-pages) into gbpuat-pantnagar-digital-twin/,
# so that old links, QR codes and installed apps get the same version. Needs no secret.
# Why and how: https://github.com/Pantnagar-io/Campus-App/blob/main/docs/publishing.md
name: campus-app

on:
  schedule:
    - cron: "7,37 * * * *"
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: campus-app

jobs:
  copy:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    env:
      FROM: https://github.com/Pantnagar-io/Campus-App.git
      FOLDER: gbpuat-pantnagar-digital-twin
      LIVE: https://teerthasrirathod.github.io/gbpuat-pantnagar-digital-twin
    steps:
      - uses: actions/checkout@v4
      - name: Fetch the published site and check that it is whole
        run: |
          git clone -q --depth 1 --branch gh-pages "$FROM" "$RUNNER_TEMP/new"
          for f in index.html app/index.html app/sw.js tuktuk/index.html privacy.html terms.html delete-account.html; do
            [ -s "$RUNNER_TEMP/new/$f" ] || { echo "::error::$f is missing or empty, nothing was copied"; exit 1; }
          done
      - name: Copy it when something changed
        id: copy
        run: |
          rm -rf "$FOLDER"
          mkdir "$FOLDER"
          git -C "$RUNNER_TEMP/new" archive HEAD | tar -x -C "$FOLDER"
          rm -f "$FOLDER/.nojekyll"
          git add -A -f "$FOLDER"
          if git diff --cached --quiet; then echo "Already the same version"; exit 0; fi
          git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "Pantnagar Campus app: $(git -C "$RUNNER_TEMP/new" log -1 --format=%s)"
          git push -q
          echo "changed=yes" >> "$GITHUB_OUTPUT"
      - name: Wait until the older address shows it
        if: steps.copy.outputs.changed == 'yes'
        run: |
          for i in $(seq 1 30); do
            sleep 20
            if curl -fsS "$LIVE/app/sw.js?$GITHUB_RUN_ID-$i" | cmp -s - "$FOLDER/app/sw.js"; then echo "Live"; exit 0; fi
          done
          echo "::error::Copied, but the older address still shows the old version after 10 minutes"
          exit 1
```

### What to know about it

- Only that one folder changes. The rest of the repository, with the personal site, is left alone.
- It copies whatever is published here. To take back a bad version, repair it in this repository; a change made by hand in that folder is overwritten at the next run.
- GitHub may start scheduled jobs late, and stops them in a public repository after 60 days without activity. If that happens, open **Actions → campus-app** and enable it again.
- When a run fails, GitHub emails the person who last edited its schedule.
- GitHub's documentation says that a push by a workflow does not start a new Pages build. In this repository it does: every publish to `gh-pages` is such a push. The last step of the job checks this each time. If it ever fails there, open **Settings → Pages** in the older repository; until that is solved, copying by hand still works.
- To switch it off: **Actions → campus-app → ⋯ → Disable workflow**.
