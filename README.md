# La Spinta — The Push

**La Spinta** (Italian for “The Push”) is a mobile-first accountability app for
daily outreach programmes: job hunters sending applications and DMs every day,
and business students doing daily comments and cold DMs. Students prove the
day's work with screenshots, keep their streak alive, and climb a visible
leaderboard. Programme admins see who is done and who is not — yet.

Created by **Shekinah Avagah**, Nigerian D2C/service brand growth strategist
and founder of Elroi Learning Academy.

> **Live:** https://laspinta.vercel.app · **API:** https://laspinta-api.sabibyshekinahavagah.workers.dev
> Real backend (15 Dec 2026): Cloudflare Worker + D1 (`laspinta-api` /
> `laspinta-db`, source in `../backend/`). Real accounts, invite-link student
> join, synced proof/leaderboard/follow-ups/wins/settings, and on-phone
> Tesseract.js OCR. The seeded demo still works without an account and is the
> automatic fallback if the API is unreachable. Reminders/nudges are not yet
> delivered by push — reminder time is stored per programme.

## The two demo programmes

- **Maureen's Job Hunt** (job-hunting type) — one combined daily outreach
  target (20) across Gmail, Instagram and LinkedIn.
- **BBA Push Group** (Business Boosters Academy) — separate quotas that must
  both be met: **20 Facebook/TikTok comments + 20 Facebook/Instagram cold
  DMs** daily. No email. Extra comments never cover missing DMs.

## Features

- **Members' gate** — dark, premium, invite-only feel; pick your programme.
- **Today screen** — progress ring, per-quota bars, streak, rank, deadline
  (Africa/Lagos), and a week strip.
- **Add proof** — bulk screenshot picker, then confirm/edit who or what each
  proof was for (one name, handle or post per line). Duplicate names are
  blocked with a message. A quota **locks at its target** — no extra credit,
  no carry-over.
- **Leaderboard** — visible standings for the whole group (motivation and
  healthy pressure), current user highlighted, updates as proof is added.
- **Follow-ups pipeline** — Responded / Did not respond / Followed up /
  Check back (with a date). Follow-ups **never count** toward the daily
  target; they are tracked separately.
- **“Yes, I got the job!” wins wall** — *job-hunting programmes only.* A big
  celebratory button, an optional role/company and start date, a confetti
  celebration, a “People are getting jobs” wall with a running count, a
  hired badge on the leaderboard, and a wins list for the admin. This
  section does not appear in comment/DM programmes like BBA.
- **Admin view** — done / not-yet counts, student list, programme settings
  (quotas, deadline, one timezone per programme, reminder time, invite-link
  placeholder), and a demo nudge button.

## Privacy — the locked rule

**Your screenshot never leaves your phone.** Proof images are selected on the
device and are never uploaded or saved. La Spinta records only who you sent
to (or which post/account you engaged), the activity, the date, and whether
the day's target is complete.

## How to run

No build step, no dependencies. Either:

- open `index.html` directly in a browser, or
- serve the folder with any static host (GitHub Pages, Cloudflare Pages):

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Progress persists in `localStorage`; use **Admin → Reset demo data** to start
over.

## Design

Dark Cloudde-style design feel throughout — deep plum-black, glowing purple
and fuchsia, glass cards — with Shekinah's brand colours only (purple,
fuchsia pink, light lilac, baby pink, black, white). Green means one thing:
**done**. Light motion only, so it stays fast on cheap phones and slow data.

## Roadmap

1. **Real backend** — Cloudflare Pages/Workers + D1, invite-link login,
   organisation approval by Shekinah, per-organisation logo/colours/own link.
2. **On-phone OCR** (Tesseract.js) so recipient names are read from
   screenshots automatically, with the same confirm/edit step.
3. **Reminders** at the admin-set time, admin override/spot-checks, and
   exports for programme owners.

## Access roles (demo)

La Spinta has three levels of access. Demo codes are shown on the gate
under **Demo access** so anyone reviewing the build can try every role;
real owner/admin/student accounts and invite-link login are live in the backend (sign in on the gate); demo codes only unlock the local demo.

| Role | Who | Demo code | Sees |
| --- | --- | --- | --- |
| 👑 Owner | Shekinah (main owner) | `owner-push` | **All** programmes: overview, manage either admin, approve organisation requests |
| 🗝️ Programme Admin | Maureen | `maureen-push` | **Only** Maureen's Job Hunt |
| 🗝️ Programme Admin | BBA Admin | `bba-push` | **Only** BBA Push Group |
| 🔥 Student | Group members | — (invite link) | Their programme: today, proof, board, follow-ups, wins (job programmes) |

- Wrong code → friendly error, no entry. Role persists in the browser;
  **Sign out / switch role** is on every signed-in screen.
- Admin isolation is enforced: a programme admin cannot open the owner
  dashboard or the other programme.
- **Owner dashboard** — every programme's students, done-today count and
  job wins, one-tap into either programme's admin, and an organisation
  approval list (organisations join free, Shekinah approves first).
- **Programme Admin page** — their students done/not-yet, editable quota
  targets, deadline and reminder time, a copyable student invite link,
  and (Maureen only) the job-wins list.

## Programme colours 🎨

Each programme admin (or the owner) can recolour **their own programme**
to match their group: preset swatches (La Spinta purple, fuchsia, lilac,
baby pink, royal blue, emerald, orange, red, gold, teal) or any custom
colour. Buttons, glows and progress change immediately, the choice
persists per programme, and students entering that programme see the
group's colour. Changing BBA's colour never touches Maureen's.
**Reset to La Spinta purple** restores the default.

## Deep links

- `?org=maureen` / `?org=bba` — opens straight into that programme
  (this is the student invite link admins copy).
- `?role=owner` — owner access-code screen.
- `?role=admin&org=bba` — that programme's admin access-code screen.

## Links

- **Live app:** https://sheky20.github.io/la-spinta/
- **Code:** https://github.com/sheky20/la-spinta
- Pretty link: https://laspinta.vercel.app
