# CONFDSA and its events

The site of the International Conference on Data Science and Analytics (CONFDSA) and the events of the
Department of Data Science and Analytics, Adana Alparslan Türkeş Science and Technology University
(confdsa.atu.edu.tr). One Next.js project with one MongoDB database and one admin panel:

- **`/`** – CONFDSA (home page, program, speakers, committees, topics, contact, …), the current year;
  earlier years at `/2026`, `/2026/program`, …
- **`/etkinlikler`** – the events (DSATalks and later ones); each at `/etkinlikler/<event>` (current year) and
  `/etkinlikler/<event>/<year>`, with its committees at `…/kurullar`
- Event Satisfaction Survey and participation certificates per event and year, `/dogrula` for certificates,
  `/kvkk` for the information notice
- **`/admin`** – the admin panel: every text, speaker, committee and file of every year, surveys, responses,
  new events and new years

```bash
cp .env.example .env   # fill in DATABASE_URL, AUTH_SECRET, NEXT_PUBLIC_SITE_URL and the SMTP keys
npm install            # also runs `prisma generate`
npm run db:push        # creates the MongoDB indexes (once, and after schema changes)
npm run dev            # http://localhost:3000
npm run build && npm start   # production, port 8080
```

Windows Server without Docker (Node.js, MongoDB service, NSSM, IIS reverse proxy): see `KURULUM.md` (Turkish).
Docker (site on port 3000; MongoDB from DATABASE_URL, a MongoDB in Docker is ready in `docker-compose.yml` as comments):

```bash
cp .env.example .env   # fill in DATABASE_URL, AUTH_SECRET, NEXT_PUBLIC_SITE_URL and the SMTP settings
docker compose up -d --build
docker compose logs -f web   # watch it start; Ctrl+C leaves it running
```

Update after a `git pull`: `docker compose up -d --build` again. Data (database, uploaded photos) stays in Docker volumes.
`NEXT_PUBLIC_SITE_URL` is built into the pages (sitemap, link previews, certificate QR codes): change it → rebuild.

## Events and years

Everything belongs to one **year of an event** (`Edition` in `prisma/schema.prisma`): texts, speakers, committees,
survey settings, questions, time windows, responses and certificates. CONFDSA is the event `confdsa` (conference
template), DSATalks is `dsatalks` (one-page event template); new events use the event template.

- *Etkinlikler ve Yıllar* in the panel opens a new year, copying the chosen parts from an earlier one (copies
  only; the earlier year never changes), makes a year current, or adds a new event.
- **Yalnızca anket** (`Event.surveyOnly`): an event used only for its survey, e.g. a course survey. It has no
  public page and is not listed on `/etkinlikler` or in the sitemap; its survey is at `/etkinlikler/<event>/anket`.
  It starts with certificates off.
- The panel works on the year chosen at the top of its menu (a cookie).
- On start-up `src/lib/bootstrap.ts` brings the database up to date: the first admin, CONFDSA 2026 and DSATalks
  2026, and the data of the first version (one survey without years) moved to DSATalks 2026.

## Content (texts, details, speakers, committees)

The pages read one content tree per year (`src/confdsa/content.ts`, `src/content/event.ts`): the texts of
`src/confdsa/i18n/messages/*.json` or `src/i18n/messages/*.json` joined into `{ tr, en }` pairs
(`src/lib/bilingual.ts`), the details (`config/site.ts`), speakers and committees (`data/`), and for CONFDSA the
published menu pages. *İçerik* in the panel edits the tree of the chosen year with one generic editor
(`src/components/admin/content`) and saves it whole into the year; texts added to the code later still show up
(defaults under the saved tree). Field names in the editor: `src/components/admin/content/labels.ts`.

Files uploaded in the panel are stored on the server's disk in `UPLOAD_DIR` (default `uploads/`, not in git) and
served at `/uploads/<folder>/<name>` with byte ranges (`src/lib/uploads.ts`, `src/app/uploads`); photos are shrunk
and saved as WebP, certificate logos as PNG. Videos are sent in 8 MB pieces (`/admin/upload/video`), small enough
for the proxy, IIS and Cloudflare limits.

The files that come with the site (committee and speaker photos, the CONFDSA poster) are kept in `seed/<group>` and
copied to `uploads/<folder>/<group>-<name>` on start-up (`src/lib/seedUploads.ts`; a file already in `uploads/` is
never overwritten), so they are served and replaced like any upload; their old `/images/...` and `/files/...`
addresses redirect. `public/` keeps only the site's own logos and icons. On start-up, uploads that no year uses any more
(removed from an album, a replaced photo) and that are older than a day are deleted (`removeUnusedUploads`). Back up `uploads/` together with the database.

**Album** (*İçerik → Albüm*, `src/lib/album.ts`, `src/components/AlbumView.tsx`): the photos and videos of a year in
sections (e.g. one per day), at `/album` for CONFDSA (published under *Yayındaki sayfalar*) and
`/etkinlikler/<event>/album` for events (the *Yayında* switch). Photos and videos are uploaded (several at once;
videos up to 4 GB, downloadable as the original); a video can also be a YouTube or Vimeo link.

**Logos** (*İçerik → Bilgiler ve bağlantılar*): the top bar shows the year's logo list (default: ATÜ for events, the
CONFDSA badge for the conference), then the event's own logo (`eventLogo`) or its name in letters; CONFDSA can hide
"ConfDSA <year>" (`showWordmark`). The dark event footer and phone menu use `eventLogoDark` (e.g. a white version)
or the name in letters.

**Sponsors** (*İçerik → Sponsorlar*, `src/lib/sponsors.ts`, `src/components/SponsorGrid.tsx`): groups of sponsors (name,
logo, link) per year. *Ana sayfada göster* adds a section to the CONFDSA home page or to the event page (with a menu
link); CONFDSA also has a `/sponsors` page, published under *Yayındaki sayfalar*.

## Survey, certificates and admin panel

- **Survey**: `/anket` for CONFDSA (its current year; off by default), `/etkinlikler/<event>/anket` for an event
  (its current year) and `/etkinlikler/<event>/<year>/anket` for an earlier year. TR/EN; after submitting, the participant downloads the certificate
  (PDF, English) and receives it by e-mail. The QR code of a year is under *QR Kod*.
  *Anket Ayarları → Sertifika* switches certificates off for a year: answers are still saved (e-mail status
  `held`), without certificate, e-mail or a valid number on `/dogrula`; switching back on can send them all.
  *Anket Ayarları → Katılımcılar*: accepted e-mail domains (e.g. `ogr.atu.edu.tr, atu.edu.tr`) and an anonymous
  survey (no name; the e-mail is kept only as a keyed fingerprint so each address answers once; status `anonymous`,
  never a certificate).
  - **Toplantı bazında** – open until closed, one response per e-mail per year;
  - **Konuşmacı bazında** – open only inside the time windows (Türkiye time, UTC+3), one response per e-mail per
    window; a form opened in a window can still be sent 15 minutes after it ends.
- **Certificates** are drawn on request (`src/lib/certificate.tsx`); numbers are `<prefix>-<year>-XXXXXX` with the
  event's prefix. The event name and the second logo come from the year (*Anket Ayarları*). Each certificate has a
  QR code for **`/dogrula`**, which checks certificates of every event and year.
- **E-mails** go through a queue in the database (`src/lib/mailQueue.ts`): one SMTP connection, one mail a second,
  retries after 1, 5, 15 and 60 minutes; *Yanıtlar* can resend all failed ones. SMTP: `SMTP_HOST`, `SMTP_PORT`,
  `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (Google Workspace: `smtp.gmail.com`, port 465, an app password).
- **`/admin`**: the first admin is created when there is none (`ADMIN_EMAIL` / `ADMIN_PASSWORD`, otherwise
  `admin@admin.com` / `admin123`). Sign-in needs the password and a 6-digit code sent by e-mail (only the password
  while `admin@admin.com` is the only admin, so a fresh installation works before e-mail is set up); 5 wrong
  passwords lock an address for 15 minutes; sessions end after 12 hours or when the password changes.
  **Şifremi unuttum** sends a one-time link (1 hour).

All links in e-mails, QR codes and certificates use `NEXT_PUBLIC_SITE_URL`, never the address in the request.

## Where things live

```
prisma/schema.prisma        Event, Edition (a year), Question, SurveySession, Response, User, …
src/app/(conference)/       CONFDSA: root layout, [year]/… pages (/program → /current/program, next.config.ts)
src/app/(event)/            event template pages, survey, /dogrula, /kvkk, admin panel and its actions
src/confdsa/                CONFDSA components, texts, data, menu (config/navigation.ts), content defaults
src/components/             event template components, survey UI, admin UI (content editor in admin/content)
src/lib/                    editions (years), bootstrap, survey, certificates, mail queue, stats, export, auth helpers
public/                     the site's own logos and icons
seed/                       committee and speaker photos, the CONFDSA poster; copied to uploads/ on start-up
```

## SEO

`src/app/sitemap.ts` lists the published CONFDSA pages, the speaker profiles and the event pages; event pages
take their title, description and link preview (`opengraph-image.tsx`) from the year's texts. The admin panel,
the surveys and `/api` stay out of search results.
