# Rent Rooms Dehradun

A mobile-first Next.js room-brokering website with public listings and enquiry forms, private admin tools, Supabase Postgres, and Vercel Blob photos.

## Local setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` in the project root.
3. In the Supabase Dashboard, open **Connect** and copy a Postgres connection string. Use the session pooler for local development on IPv4-only networks. For Vercel serverless functions, use the transaction pooler connection string. Replace `[YOUR-PASSWORD]` with your database password, URL-encoding reserved characters.
4. Put the connection string in `.env.local` as `DATABASE_URL`. Fill in the other required values:

   ```dotenv
   DATABASE_URL=                 # Supabase Postgres connection string
   BLOB_READ_WRITE_TOKEN=        # Vercel Blob read/write token
   NEXT_PUBLIC_SITE_URL=         # Local: http://localhost:3000; production: https://roomito.in
   RENTROOMS_ADMIN_EMAIL=        # Admin login email
   RENTROOMS_ADMIN_PASSWORD=     # Strong, unique admin password
   RENTROOMS_SESSION_SECRET=     # Random secret of at least 32 characters
   ```

   Keep `.env.local` private and never commit it. Generate a session secret with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Apply the database schema migration from the project root:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

   Find the project reference in the Supabase Dashboard URL or Project Settings. The migration creates the application tables and indexes, seeds the pinned areas, and enables row-level security. The app uses a private server-side Postgres connection; no Data API policies are created, so public/anonymous API access to these tables remains denied.
6. Install dependencies and start the app:

   ```powershell
   npm install
   npm run dev
   ```

The public pages render without database configuration. Room submissions, renter requests, and private admin tools require the Supabase Postgres connection string and migrations above. The app does not create database tables at runtime. The initial migration creates a new, empty application schema; it does not transfer existing users, room listings, requests, or saved rooms from another database.

## Deploy to Vercel

1. Add the environment variables above to the Vercel project settings for Production (and Preview if desired). Set `DATABASE_URL` to the Supabase transaction-pooler connection string for serverless deployments.
2. Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS deployment URL.
3. Import this project into Vercel and deploy.
4. Open `/admin/login` and sign in with the configured admin email and password.

Customer room listings and renter requests can be submitted without an account. Admin tools remain private and require the configured admin email and password.

## Important behavior

- Visitors can submit room listings and renter requests without an account. Submissions are rate-limited and reviewed by the broker before listings are published.
- Public listing queries return only approved/booked room fields; owner names, owner mobile numbers and exact addresses remain admin-only.
- Photos are stored privately in Vercel Blob and served through an access-checked image route. Approved/booked listing photos are public through the app; pending/cancelled photos require admin access.
- Owner and admin photo uploads are resized in the browser to at most 1600 px, converted to JPEG below 500 KB per image, and limited to 4 MB of image data per request. The server stores them as WebP, resized to at most 1200 px and compressed below 300,000 bytes.
- To add photos to an already-approved room, open the admin dashboard's Rooms tab and use Add room photos. Existing submissions are not uploaded automatically when Blob is configured later.
- Saved rooms are stored locally in the visitor's browser.
- The private admin area uses an HTTP-only session cookie. In production, it is secure, SameSite=Strict, scoped to `/`, and shared by `roomito.in` and `www.roomito.in`; preview deployments use host-only cookies.
- Brokerage is 50% of one month's rent. Public broker contact: +91 98372 74296 and @rentroomsdehradun.

## Checks

```powershell
npm run typecheck
npm run lint
npm run build
```
