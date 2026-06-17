-- Run this in the Supabase SQL Editor as ONE query, click Run, wait for success.
-- Then run multi-tenant-schema-fixed.sql in a SEPARATE query.
--
-- PostgreSQL does not allow using a new enum label in the same transaction as
-- ALTER TYPE ... ADD VALUE (error 55P04). This file only adds labels; the
-- multi-tenant script references them — so they must be committed first (separate Run).
--
-- IF NOT EXISTS requires PostgreSQL 15+ (Supabase default).

ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'clinic_admin';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'super_admin';
