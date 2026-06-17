-- Fixes "new row violates row-level security policy for table clinics" when:
-- 1) multi-tenant-schema-fixed.sql enabled RLS but never added an INSERT policy, or
-- 2) (mitigated in app) INSERT...RETURNING failed SELECT RLS before profile.clinic_id was set.
--
-- Safe to run after multi-tenant; superseded by super-admin-rls.sql if you run that next
-- (same policy name — that file DROP/CREATEs with auth_profile_* helpers).

DROP POLICY IF EXISTS "Users can create a clinic when allowed" ON public.clinics;
CREATE POLICY "Users can create a clinic when allowed" ON public.clinics
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'super_admin'::user_role
  )
  OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.clinic_id IS NULL
  )
);
