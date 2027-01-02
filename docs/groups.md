# Groups: one roof for the campus

**The idea.** A person says once who they are, and is in the right groups. They should not have to hunt for a link, and nobody should wonder which group is the real one.

## What works today

| Group | How a person gets in |
| --- | --- |
| **Class** | By itself, from the degree, branch and year given when registering. Alumni get the class of their year |
| **Hostel** | After the student ID is checked. The card is read on the student's own phone; its photo is not sent. Women's and men's hostels are kept apart |
| **Gym** | Anyone who wants to |

Teachers, retired teachers and staff each have a group. It opens when 10 confirmed people are in it (`A.ROOM_FROM`); until then the Groups page says so. Groups for departments, colleges and societies exist in the database but are hidden for now, so that people see a few living groups and not many empty ones (`A.keepGroup` in `campus/app/logic.js`).

In a group people write, reply and react, and see who has read what. Photos and videos cannot be sent, for safety. Each group can have its own admins; the team that runs the app handles reports. Who may read, join or let someone in is decided in the database ([database.md](database.md)).

## What a digital university needs next

Today every member of a group sees the same. A campus also needs rooms that only some may open: residents and wardens talk under one roof, but a resident must not read the wardens' room. This was designed and tried as a prototype before accounts existed. The rules are in `campus/app/groups.js` and tested; they are **not** connected to the live groups.

### Groups and levels (design)

| Group | 1 Member | 2 In charge | 3 Head | Their private room |
| --- | --- | --- | --- | --- |
| Class | Student | Class representative | Advisor | Reps and advisor |
| Department | Student | Faculty | Head | Faculty |
| Lab | Member | Guide | Lab head | Guides |
| College | Student | Faculty | Dean | Faculty and dean |
| Hostel | Resident | Warden | Chief warden | Wardens |
| Society | Member | Coordinator | Staff counsellor | Coordinators |

### Rooms (design)

| Room | Who reads | Who writes |
| --- | --- | --- |
| Posts: events, brochures, news | Everyone on campus | In charge |
| Talk | Members | Members |
| Tasks: who, by when, state | Members, and the group a task is sent to | Members |
| Attendance | In charge; a member sees only their own | In charge |
| Complaints (hostel, department, college) | In charge; a member sees only their own | Members |
| The private room | In charge and head only | In charge and head |

A task sent to another group shows in both. That is the link *between* groups; the rooms are what is *inside* one.

### Before it can be real

1. **Someone who confirms levels.** Nobody may choose "Warden" for themselves. A head confirms those in charge; those in charge confirm members.
2. **Access rules in the database** for each level, tested by trying to read what one should not.
3. **Rules for people's data**: who reads complaints, who sees one about a warden, how long talk and attendance are kept. Access levels are not encryption: whoever runs the database can technically read it, and people must be told so.
4. **The institution's agreement**, and a pilot with one hostel or one department.

Attendance kept by a group would be its own list, not the university's official attendance.

## Ask Pantnagar

Anyone can ask for anything, small or big, by name or anonymously: a machine for a hostel, a blanket for a stray dog, where to print at night. Each ask is one thread. It is kept uncluttered by design:

- **Repeats are caught while typing**, and "I want this too" counts people instead of collecting "same here" comments. The most wanted come first.
- **An ask is closed only with a one-line answer.** The Solved list shows just the question and that answer, so it becomes a small searchable handbook of the campus.
- **It leads somewhere**: someone presses "I can help" (with their name), or the asker gives it to a group, where it becomes a task.

Anonymous asks store no name on the phone.

Today an ask is kept on the phone that wrote it and travels inside a link. In [Mission Latency](vision.md) this is the heart of the app: a question should reach the person who can help. To get there it needs to be shared, matched with people by what they know, and moderated. It also has to be decided, and told to people, whether an anonymous author can ever be found.
