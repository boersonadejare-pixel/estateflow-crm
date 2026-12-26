# EstateFlow CRM

CRM for real estate agencies, built with React, TypeScript, Vite and Supabase.

## Run it
Requires Node 18 or newer.

    npm install
    npm run dev       # local development
    npm run build     # type-check and build to dist/index.html

## Layout

    src/types.ts          domain models (starting point for the database design)
    src/data/seed.ts      demo data
    src/store/store.tsx   all reads and writes; the place to connect a backend
    src/lib/              routing, formatting, metrics
    src/lib/insights.ts   every dashboard figure, so sections agree
    src/components/       layout, UI kit, forms, charts, property illustrations
    src/pages/            one file per screen
    src/styles.css        design tokens and styles

## Demo behaviour
- Changes are saved in the browser and start fresh each day. "Reset demo data" is in the profile menu.
- The demo workspace is synthetic and labelled on every page. On a Supabase-connected site, open it from the sign-in screen, the profile menu, or by adding `?demo` to the address. It never writes to the database.
- Demo listing photos are Unsplash images loaded from images.unsplash.com; they are representative, not real properties. Credits are in `src/data/seed.ts`.
- Property pictures are illustrations. Upload a photo when adding a property, or put photos in `src/assets/properties/` named by property ID.
- The dashboard date range compares each period with the one before it. Month ranges use calendar months.
- Notification emails are not sent yet.

## Supabase
The app uses Supabase when `.env.local` has `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; without them it runs on demo data.

- Project `estateflow-crm` (ref `gueblqfumbrdodmhxgur`, London). Both migrations and the `invite-member` function are deployed.
- `supabase/bootstrap.sql` creates the first agency and administrator.
- Invitations and password resets need the Site URL set under Authentication > URL Configuration, and custom SMTP to reach people outside your Supabase team.
- `supabase/tests/` is for a plain local Postgres only.
