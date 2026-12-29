# The database

The app uses one [Supabase](https://supabase.com) project: accounts, a Postgres database, private and public files, live updates, and one server function for phone alerts. The 3D campus and the study guides need none of it.

## The rule that matters

**The page is never trusted.** The key in [`campus/tuktuk/config.json`](../campus/tuktuk/config.json) is public by design, and anyone can send any request with it. So every table has row-level security, and what a person may read or change is decided there. Most tables cannot be read directly at all: the app calls functions that check who is asking and return only what that person may see.

The secret (`service_role`) key must never be in this repository. The build stops if it finds one.

## What is kept

| Area | Tables |
| --- | --- |
| People | `profiles`, `student_ids`, `person_reports`, `agreements` (who said yes to which version of the terms, and who said that they are 18 or older, each with its time; never a date of birth) |
| Groups | `spaces`, `space_members`, `space_asks`, `space_admins`, `posts`, `post_reports` |
| Messages | `messages` (about an offer), `direct` (between two people), `reacts`, `room_marks` (seen and muted) |
| Discussions | `talk`, `talk_likes`, `talk_reports` |
| Market | `offers`, `bids`, `reports`, `shops`, `shop_taps` |
| Study | `study_papers`, `study_reports`, `class_papers`, `guide_reviews` |
| Running the app | `team`, `team_invites`, `team_log`, `team_mail`, `notices`, `surveys`, `survey_answers`, `feedback`, `push_subs` |

Files are in five buckets. `cards`, `chat` and `study` are private. Files in `offers` and `talk` open for anyone who has their address. **Deleting an account empties all five first** (`C.BOXES` in `cloud.js`), because afterwards nobody may delete those files. Add a new bucket there too.

What this means for a person, in plain words: the [privacy policy](https://pantnagar-io.github.io/Campus-App/privacy.html). **Change it in the same commit** when you store something new.

## Changing it

Each change is one file in [`supabase/migrations/`](../supabase/migrations), named by date. The first line says what it is for.

1. Write the change as a new file. Do not edit an old one.
2. Give a new table row-level security and take away direct access: `alter table … enable row level security; revoke all on … from anon, authenticated;`
3. A function that runs with higher rights (`security definer`) sets `search_path = ''` and checks `auth.uid()` first.
4. Try it as another person: read, change and delete what you should not be able to.
5. Look at Supabase's own advisor for security and speed.

## Phone alerts

A row in the database calls [`supabase/functions/push`](../supabase/functions/push), which asks the database what to send and to whom, encrypts it and hands it to the phone maker's service. The signing key was made by the function on its first run and never leaves the server. The function answers only the two addresses of the app (`SITES` in `index.ts`): add a new address there, or alerts cannot be turned on from it.

## Your own copy

1. Make a free Supabase project and run the files in `supabase/migrations/` in order of their names, then deploy `supabase/functions/push`.
2. Put the project's URL and **publishable** key into `campus/tuktuk/config.json`.
3. Under Authentication, add the address of your copy to the redirect addresses if you use Google.
4. The first person who runs the app is set by hand: `profiles.admin`.

The files were written while the app was live and have not yet been tried on an empty project. If one fails, please open an issue.
