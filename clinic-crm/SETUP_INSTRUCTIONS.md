# Clinic CRM — Setup (multi-tenant)

## Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project (URL + anon key + service role key)

## 1. Database migration order

In **Supabase → SQL Editor**, run scripts **in this order** on a fresh project (or merge carefully if you already have data):

1. [`supabase/schema.sql`](supabase/schema.sql) — base tables and initial RLS (skip if tables already exist).
2. [`supabase/auto-profile.sql`](supabase/auto-profile.sql) — `handle_new_user` trigger on `auth.users`.
3. [`supabase/before-multi-tenant-user-role-enum.sql`](supabase/before-multi-tenant-user-role-enum.sql) — adds `clinic_admin` / `super_admin` to `user_role` (**run alone**, one **Run**, then continue). Avoids PostgreSQL `55P04` when running the next file.
4. [`supabase/multi-tenant-schema-fixed.sql`](supabase/multi-tenant-schema-fixed.sql) — clinics, `clinic_id`, RLS, invitations, updated `handle_new_user` with invitation support.
5. [`supabase/app_alignment.sql`](supabase/app_alignment.sql) — doctor columns, patient MRN, appointment `visit_type` / soft delete, reminders table, stats fix.
6. [`supabase/super-admin-rls.sql`](supabase/super-admin-rls.sql) — `is_platform_super_admin()` + RLS so `profiles.role = 'super_admin'` can manage all clinics (run after step 5).

If Postgres logs show **`type "user_role" does not exist`**, the base types/tables were never created. Run [`supabase/repair-signup-database.sql`](supabase/repair-signup-database.sql) once in the SQL Editor, then try sign-up again (or prefer a full clean run of step 1 [`schema.sql`](supabase/schema.sql) on a new project). That script now extends `clinics` with columns the app expects (`address`, `phone`, `settings`, etc.).

If **Create clinic** fails with a database error about a missing column on `clinics`, run [`supabase/align-clinics-columns.sql`](supabase/align-clinics-columns.sql) once (safe if columns already exist).

If **Create clinic** fails with **`new row violates row-level security policy for table "clinics"`**, run [`supabase/fix-clinics-rls-create.sql`](supabase/fix-clinics-rls-create.sql) once (adds the missing `INSERT` policy). If you use [`supabase/super-admin-rls.sql`](supabase/super-admin-rls.sql), it already replaces this policy with the same rule via `auth_profile_*` helpers.

If the app or API returns **`42P17` / infinite recursion detected in policy for relation "profiles"`**, re-run step 6 [`supabase/super-admin-rls.sql`](supabase/super-admin-rls.sql) in the SQL Editor (it defines `auth_profile_*` helpers so policies no longer subquery `profiles` under RLS). Safe to run again on an existing project.

If sign-up shows **“Database error saving new user”** only after enums exist, apply [`supabase/fix-handle-new-user-signup.sql`](supabase/fix-handle-new-user-signup.sql) once (corrects `handle_new_user` to use `FOUND` instead of a broken `RECORD IS NOT NULL` check).

**Platform super admin (manual):** after your own user exists in `public.profiles`, run once in SQL Editor (replace the email):

`UPDATE public.profiles SET role = 'super_admin'::user_role, is_clinic_admin = true WHERE lower(email) = lower('you@yourdomain.com');`

Use very few super admins; enable MFA for that account in Supabase Auth.

Verify tables: `clinics`, `profiles` (with `clinic_id`, `is_active`), `patients`, `appointments`, `doctors`, `user_invitations`, `appointment_reminders`.

## 2. Environment variables

Create `.env.local` in the project root (never commit real keys):

```env
NEXT_PUBLIC_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
# Use either the legacy anon JWT or the dashboard "publishable" key (same role for the browser).
NEXT_PUBLIC_SUPABASE_ANON_KEY="your_anon_key"
# NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."  # alternative to ANON_KEY
SUPABASE_SERVICE_ROLE_KEY="your_service_role_key"

NEXT_PUBLIC_SITE_URL="http://localhost:3000"

# Optional: protect manual cron runs; Vercel Cron also allows x-vercel-cron in production
CRON_SECRET="generate_a_long_random_string"

# Optional WhatsApp (CallMeBot, etc.) — see app/api/send-whatsapp/route.ts
WHATSAPP_API_KEY=""
```

## 3. Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`, sign up, create a clinic (`/clinic/create`), then add patients and appointments.

Optional WhatsApp sidecar:

```bash
npm run whatsapp-service
```

## 4. Multi-tenant smoke test

1. Register **User A**, create **Clinic A**, add a patient.
2. Sign out. Register **User B**, create **Clinic B**, add a patient.
3. As User A, confirm you **cannot** see Clinic B’s patients or appointments (RLS).

## 5. Staff invitations

1. As clinic admin, open the dashboard **Invite staff** section.
2. Create an invite; share the **accept URL** with the colleague.
3. They sign up or sign in with the **same email** as the invite, then open the accept link (or call accept after login).

## 6. Appointment reminders (cron)

- Rows are created when appointments are saved (see `/api/appointments/schedule-reminders`).
- Hourly processing: `GET /api/cron/appointment-reminders` with `Authorization: Bearer $CRON_SECRET`, or deploy to **Vercel** with [`vercel.json`](vercel.json) cron (uses `x-vercel-cron`).

## 7. Supabase project paused

If the database was idle, restore the project from the Supabase dashboard, then confirm the API responds:

```bash
curl -sI "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/" -H "apikey: ${NEXT_PUBLIC_SUPABASE_ANON_KEY:-$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}"
```

You should see HTTP `200` or `401` (not connection errors).
