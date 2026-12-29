# Tuk-tuk rides

Part of the [Pantnagar Campus App](../README.md). A student says where to, the nearest free driver is asked, comes, and is paid in cash. A driver has one large button at a time, in Hindi first. The app knows no fare: "Cash. Agree on the fare with the driver."

## Addresses

| Who | Address |
| --- | --- |
| Students | `/tuktuk/#student` |
| Drivers | `/tuktuk/#driver`, or `#driver?auto=UK06%20TA%201234` to fill in the number |
| The people who run the app | `/app/#rides`, from the dashboard: open or close booking, choose testers, let drivers in, stop them, read reports |
| QR stickers | `/tuktuk/qr.html` |

`#student` and `#driver` on the 3D campus lead to the same pages. The 3D campus shows no live tuk-tuks any more, and the old public channels, on which anybody could read positions without logging in, are not used.

## A ride

`searching` → `accepted` → `arrived` → `riding` → `done`, or `cancelled`, or `nobody`.

1. The student is logged in and chooses the start (the phone's position, a place, or a point on the map), the end and 1 to 4 people.
2. The server offers the ride to the nearest free driver for 20 seconds, then to the next. After 3 minutes without a yes it ends as `nobody`.
3. Both see first names, the student sees the number of the tuk-tuk, its live position and the minutes.
4. The driver says "I have arrived" with a slide (or the plain button below it). The student says a 4-digit code, and only that code starts the ride.
5. The driver ends the ride and takes the cash. Both can give stars and report a problem. 112 is at the top of every screen.

Everything is decided in the database ([database.md](database.md)). The screens only show the state they are given, so a reload or a second phone shows the same ride.

Booking has a switch on the owner's page. While it is closed, only the owner and the testers can ask or drive; drivers can already apply.

## What is stored, and for how long

| What | How long |
| --- | --- |
| A driver's position: only the newest one, only on duty | Until duty ends, or 2 minutes without a new one |
| A ride: places, times, people, how it ended, stars | The exact points 24 hours after the end, the rest 90 days. Longer only while a report is open |
| A driver: name, number, approved or stopped, note | Until the account is deleted |
| Photos of the driver's licence, registration and insurance (private, only for the driver and the people of the team with the power "people") | While the person drives: until new ones are sent, the owner says no, or the account is deleted |
| A student's position | Never. Only the start of the ride |

People who are logged in see free tuk-tuks as points rounded to about 100 m, without a name. Nobody is shown a phone number or email. Deleting an account deletes all of it. The [privacy policy](../campus/legal/privacy.html) says the same: change both together, and `A.TERMS` in `campus/app/who.js` with its date.

## How it works

| File (`campus/tuktuk/`) | Job |
| --- | --- |
| `rides.js` | `TT.rides`: every request to the server, and following a ride live |
| `rideStudent.js`, `rideDriver.js` | the screens of each side |
| `uiOverlay.js` | what both share: look, sheet, markers, dialogs, the phone's position, sound, keeping the screen on |
| `radarGeo.js`, `lightMap.js` | places, roads, ways and distances; the 2D map. The app uses them too |
| `rideFake.js` | `TT.rides` with made-up people, for trying it. Never published |

`campus/app/rideowner.js` is the page for drivers and reports.

- The way on the map, distances and minutes are worked out on the phone from the campus's own roads. No map company is asked, so nobody else learns where people go.
- Minutes assume 15 km/h.
- A driver's phone sends its position every 5 to 8 seconds, only on duty and only while the page is on the screen.
- The projection uses the twin's own 110,540 m per degree of latitude. 111,320 would put markers up to 30 m off the roads.

## Trying it without a server

    node tools/ride_preview.mjs

Then open `http://localhost:8123/site/preview/`: a student's and a driver's phone side by side, with a list of the hard moments (nobody free, cancelled, no internet, no position, a new driver, and more). Two tabs of one browser work as well. The made-up rides start only on localhost, only with `?fake` in the address, and `tools/make_site.mjs` neither includes the file nor keeps the preview.

`node --test tools/tuktuk.test.mjs` checks the logic.

## Limits to know

- **Drivers must keep the page open.** Browsers stop the position when the driver opens another app or locks the phone. The screen is kept awake on duty where the phone can do that, and otherwise the page asks the driver to set it. Working in the background needs an Android app.
- **The bell needs one touch.** After a reload a browser plays no sound until the page has been touched. The driver's page then shows a button for it.
- **Approval is by hand.** The team looks at the name and the number. It is not a check of licence or papers.

## Settings for a copy of the project

[`campus/tuktuk/config.json`](../campus/tuktuk/config.json) holds the **Project URL** and the **publishable** key (`sb_publishable_...`, or the older `anon` key). Never the secret or `service_role` key: the build stops if it finds one. The repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` win over the file. How to set up the database: [database.md](database.md).
