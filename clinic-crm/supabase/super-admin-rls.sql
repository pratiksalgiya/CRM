-- =====================================================
-- CLINIC CRM — Platform super_admin RLS (run after app_alignment.sql)
-- =====================================================
-- Uses SECURITY DEFINER helpers for the caller's profile row so policies never
-- subquery public.profiles under RLS (avoids infinite recursion / 42P17).
--
-- Bootstrap: UPDATE public.profiles SET role = 'super_admin' WHERE email = 'your@email';

CREATE OR REPLACE FUNCTION public.is_platform_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'super_admin'::user_role
  );
$$;

REVOKE ALL ON FUNCTION public.is_platform_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_platform_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_super_admin() TO service_role;

-- Caller’s clinic_id (bypasses RLS on profiles; safe: only own row by auth.uid())
CREATE OR REPLACE FUNCTION public.auth_profile_clinic_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.clinic_id FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_profile_clinic_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_profile_clinic_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auth_profile_clinic_id() TO service_role;

-- Clinic admin flag OR role clinic_admin (invitations / patient delete patterns)
CREATE OR REPLACE FUNCTION public.auth_profile_is_clinic_admin_gate()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(p.is_clinic_admin, false) OR (p.role = 'clinic_admin'::user_role)
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_profile_is_clinic_admin_gate() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_profile_is_clinic_admin_gate() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auth_profile_is_clinic_admin_gate() TO service_role;

-- Broader manager: admin / clinic_admin / flag (doctors, some deletes)
CREATE OR REPLACE FUNCTION public.auth_profile_is_staff_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(p.is_clinic_admin, false)
    OR p.role IN ('clinic_admin'::user_role, 'admin'::user_role)
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_profile_is_staff_manager() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_profile_is_staff_manager() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auth_profile_is_staff_manager() TO service_role;

-- ---------- CLINICS ----------
DROP POLICY IF EXISTS "Users can view their own clinic" ON public.clinics;
CREATE POLICY "Users can view their own clinic" ON public.clinics
FOR SELECT TO authenticated
USING (
  public.is_platform_super_admin()
  OR id = public.auth_profile_clinic_id()
);

DROP POLICY IF EXISTS "Clinic admins can update their clinic" ON public.clinics;
CREATE POLICY "Clinic admins can update their clinic" ON public.clinics
FOR UPDATE TO authenticated
USING (
  public.is_platform_super_admin()
  OR (id = public.auth_profile_clinic_id() AND public.auth_profile_is_clinic_admin_gate())
)
WITH CHECK (
  public.is_platform_super_admin()
  OR (id = public.auth_profile_clinic_id() AND public.auth_profile_is_clinic_admin_gate())
);

DROP POLICY IF EXISTS "Users can create a clinic when allowed" ON public.clinics;
CREATE POLICY "Users can create a clinic when allowed" ON public.clinics
FOR INSERT TO authenticated
WITH CHECK (
  public.is_platform_super_admin()
  OR public.auth_profile_clinic_id() IS NULL
);

-- ---------- PROFILES ----------
DROP POLICY IF EXISTS "Users can view profiles in their clinic" ON public.profiles;
CREATE POLICY "Users can view profiles in their clinic" ON public.profiles
FOR SELECT TO authenticated
USING (
  public.is_platform_super_admin()
  OR id = auth.uid()
  OR (
    public.auth_profile_clinic_id() IS NOT NULL
    AND clinic_id = public.auth_profile_clinic_id()
  )
);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles
FOR UPDATE TO authenticated
USING (public.is_platform_super_admin() OR id = auth.uid())
WITH CHECK (public.is_platform_super_admin() OR id = auth.uid());

-- ---------- PATIENTS (optional until schema / app_alignment) ----------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'patients') THEN
    DROP POLICY IF EXISTS "Users can view patients in their clinic" ON public.patients;
    CREATE POLICY "Users can view patients in their clinic" ON public.patients
    FOR SELECT TO authenticated
    USING (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );

    DROP POLICY IF EXISTS "Users can insert patients in their clinic" ON public.patients;
    CREATE POLICY "Users can insert patients in their clinic" ON public.patients
    FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );

    DROP POLICY IF EXISTS "Users can update patients in their clinic" ON public.patients;
    CREATE POLICY "Users can update patients in their clinic" ON public.patients
    FOR UPDATE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    )
    WITH CHECK (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );

    DROP POLICY IF EXISTS "Clinic admins can delete patients in their clinic" ON public.patients;
    CREATE POLICY "Clinic admins can delete patients in their clinic" ON public.patients
    FOR DELETE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR (
        clinic_id = public.auth_profile_clinic_id()
        AND public.auth_profile_is_clinic_admin_gate()
      )
    );
  END IF;
END $$;

-- ---------- APPOINTMENTS ----------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'appointments') THEN
    DROP POLICY IF EXISTS "Users can view appointments in their clinic" ON public.appointments;
    CREATE POLICY "Users can view appointments in their clinic" ON public.appointments
    FOR SELECT TO authenticated
    USING (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );

    DROP POLICY IF EXISTS "Users can insert appointments in their clinic" ON public.appointments;
    CREATE POLICY "Users can insert appointments in their clinic" ON public.appointments
    FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );

    DROP POLICY IF EXISTS "Users can update appointments in their clinic" ON public.appointments;
    CREATE POLICY "Users can update appointments in their clinic" ON public.appointments
    FOR UPDATE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    )
    WITH CHECK (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );

    DROP POLICY IF EXISTS "Users can delete appointments in their clinic" ON public.appointments;
    CREATE POLICY "Users can delete appointments in their clinic" ON public.appointments
    FOR DELETE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR clinic_id = public.auth_profile_clinic_id()
    );
  END IF;
END $$;

-- ---------- USER INVITATIONS ----------
DROP POLICY IF EXISTS "Clinic admins can view invitations for their clinic" ON public.user_invitations;
CREATE POLICY "Clinic admins can view invitations for their clinic" ON public.user_invitations
FOR SELECT TO authenticated
USING (
  public.is_platform_super_admin()
  OR (
    clinic_id = public.auth_profile_clinic_id()
    AND public.auth_profile_is_clinic_admin_gate()
  )
);

DROP POLICY IF EXISTS "Clinic admins can send invitations for their clinic" ON public.user_invitations;
CREATE POLICY "Clinic admins can send invitations for their clinic" ON public.user_invitations
FOR INSERT TO authenticated
WITH CHECK (
  public.is_platform_super_admin()
  OR (
    clinic_id = public.auth_profile_clinic_id()
    AND public.auth_profile_is_clinic_admin_gate()
  )
);

DROP POLICY IF EXISTS "Clinic admins can delete invitations for their clinic" ON public.user_invitations;
CREATE POLICY "Clinic admins can delete invitations for their clinic" ON public.user_invitations
FOR DELETE TO authenticated
USING (
  public.is_platform_super_admin()
  OR (
    clinic_id = public.auth_profile_clinic_id()
    AND public.auth_profile_is_staff_manager()
  )
);

-- ---------- DOCTORS (optional until schema / app_alignment) ----------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'doctors') THEN
    DROP POLICY IF EXISTS "Users can view doctors in their clinic" ON public.doctors;
    CREATE POLICY "Users can view doctors in their clinic" ON public.doctors
    FOR SELECT TO authenticated
    USING (
      public.is_platform_super_admin()
      OR (
        clinic_id IS NOT NULL
        AND clinic_id = public.auth_profile_clinic_id()
        AND public.auth_profile_clinic_id() IS NOT NULL
      )
    );

    DROP POLICY IF EXISTS "Users can insert doctors in their clinic" ON public.doctors;
    CREATE POLICY "Users can insert doctors in their clinic" ON public.doctors
    FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_super_admin()
      OR (
        clinic_id = public.auth_profile_clinic_id()
        AND public.auth_profile_clinic_id() IS NOT NULL
        AND public.auth_profile_is_staff_manager()
      )
    );

    DROP POLICY IF EXISTS "Users can update doctors in their clinic" ON public.doctors;
    CREATE POLICY "Users can update doctors in their clinic" ON public.doctors
    FOR UPDATE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR (
        clinic_id = public.auth_profile_clinic_id()
        AND public.auth_profile_clinic_id() IS NOT NULL
      )
    )
    WITH CHECK (
      public.is_platform_super_admin()
      OR (
        clinic_id = public.auth_profile_clinic_id()
        AND public.auth_profile_clinic_id() IS NOT NULL
      )
    );

    DROP POLICY IF EXISTS "Clinic admins can delete doctors in their clinic" ON public.doctors;
    CREATE POLICY "Clinic admins can delete doctors in their clinic" ON public.doctors
    FOR DELETE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR (
        clinic_id = public.auth_profile_clinic_id()
        AND public.auth_profile_is_staff_manager()
      )
    );
  END IF;
END $$;

-- ---------- APPOINTMENT REMINDERS (optional table) ----------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'appointment_reminders') THEN
    DROP POLICY IF EXISTS "Staff can view reminders for their clinic" ON public.appointment_reminders;
    CREATE POLICY "Staff can view reminders for their clinic" ON public.appointment_reminders
    FOR SELECT TO authenticated
    USING (
      public.is_platform_super_admin()
      OR (
        public.auth_profile_clinic_id() IS NOT NULL
        AND clinic_id = public.auth_profile_clinic_id()
      )
    );

    DROP POLICY IF EXISTS "Staff can insert reminders for their clinic" ON public.appointment_reminders;
    CREATE POLICY "Staff can insert reminders for their clinic" ON public.appointment_reminders
    FOR INSERT TO authenticated
    WITH CHECK (
      public.is_platform_super_admin()
      OR (
        public.auth_profile_clinic_id() IS NOT NULL
        AND clinic_id = public.auth_profile_clinic_id()
      )
    );

    DROP POLICY IF EXISTS "Staff can update reminders for their clinic" ON public.appointment_reminders;
    CREATE POLICY "Staff can update reminders for their clinic" ON public.appointment_reminders
    FOR UPDATE TO authenticated
    USING (
      public.is_platform_super_admin()
      OR (
        public.auth_profile_clinic_id() IS NOT NULL
        AND clinic_id = public.auth_profile_clinic_id()
      )
    )
    WITH CHECK (
      public.is_platform_super_admin()
      OR (
        public.auth_profile_clinic_id() IS NOT NULL
        AND clinic_id = public.auth_profile_clinic_id()
      )
    );
  END IF;
END $$;
