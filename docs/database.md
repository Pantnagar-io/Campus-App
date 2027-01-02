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
| Tuk-tuk rides | `private.ride_drivers` (who may drive, and the newest position while on duty), `private.rides`, `private.ride_offers`, `private.ride_reports`, `private.ride_switch`, `private.ride_testers` |
| Study | `study_papers`, `study_reports`, `class_papers`, `guide_reviews` |
| Running the app | `team`, `team_invites`, `team_log`, `team_mail`, `notices`, `surveys`, `survey_answers`, `feedback`, `push_subs` |

Files are in five buckets. `cards`, `chat` and `study` are private. Files in `offers` and `talk` open for anyone who has their address. **Deleting an account empties all five first** (`C.BOXES` in `cloud.js`), because afterwards nobody may delete those files. Add a new bucket there too.

What this means for a person, in plain words: the [privacy policy](https://pantnagar-io.github.io/Campus-App/privacy.html). **Change it in the same commit** when you store something new.

## Tuk-tuk rides

[`20261230_tuktuk_rides.sql`](../supabase/migrations/20261230_tuktuk_rides.sql) decides everything about a ride; [`campus/tuktuk/rides.js`](../campus/tuktuk/rides.js) only asks. Tests: `node --test tools/rides.test.mjs` and `tools/db/rides.test.mjs`.

- **Closed until the owner opens it.** `private.ride_switch` is off after the migration. While it is off, only the owner and the testers they name can ask, go on duty or be offered a ride. Closing it lets accepted rides finish, ends those that still search and takes the drivers off duty.
- **One lock.** Every function that changes a ride first takes `private.ride_lock()`, one lock for all rides. Unique indexes forbid a second open ride for a student or a driver as well. A new function that writes must take the lock too, and before it changes or locks any row: otherwise two calls can wait for each other (`20270103_ride_lock_order.sql` put this right in two places).
- **No scheduler needed.** An offer that ran out moves on when anybody asks for the state (`private.ride_move()`). Where `pg_cron` can be switched on, the database also does it every minute; the file does that by itself.
- **What is deleted.** A position when duty ends or after 2 minutes of silence, duty after 15 minutes of silence, the exact points of a ride after 24 hours, the ride after 90 days unless a report about it is open. Without `pg_cron` this happens when somebody opens the app or the tuk-tuk page; until then an old position is stored but shown to nobody.
- **Asking, not listening.** The page asks every 3 to 8 seconds, only while it is on the screen, and does not use Supabase Realtime. The server needs a driver's position anyway to choose the nearest, somebody has to ask so that late offers move on, every answer is checked anew, and it can be tested here. With 20 drivers on duty for 6 hours and 100 rides of 15 minutes a day that is about 80,000 small requests a day (54,000 on duty, 26,000 for rides) and no Realtime message. Requests are not counted on the free plan, but their size is: at about 1.2 KB each some 3 GB a month, of 5 GB. The numbers to change are in `PACE` in `rides.js`.
- **Alerts** go out for an offer, for "accepted", "arrived" and a cancelled ride. They carry their own lifetime: deploy `supabase/functions/push` again before the first ride.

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
