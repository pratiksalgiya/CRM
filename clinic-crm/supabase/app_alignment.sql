-- =====================================================
-- CLINIC CRM — App alignment (run AFTER auto-profile + multi-tenant-schema-fixed)
-- Adds doctor columns, clinic-scoped doctor RLS, patient MRN, appointment fields,
-- reminder queue, profile is_active, stats fix, indexes.
-- =====================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------- DOCTORS: columns expected by the Next.js app ----------
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS first_name TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS last_name TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS license_number TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS qualifications TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS experience_years INTEGER;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS availability_schedule JSONB;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

UPDATE public.doctors SET first_name = COALESCE(NULLIF(trim(first_name), ''), 'Unknown') WHERE first_name IS NULL OR trim(first_name) = '';
UPDATE public.doctors SET last_name = COALESCE(NULLIF(trim(last_name), ''), 'Doctor') WHERE last_name IS NULL OR trim(last_name) = '';

ALTER TABLE public.doctors ALTER COLUMN first_name SET DEFAULT 'Unknown';
ALTER TABLE public.doctors ALTER COLUMN last_name SET DEFAULT 'Doctor';
ALTER TABLE public.doctors ALTER COLUMN first_name SET NOT NULL;
ALTER TABLE public.doctors ALTER COLUMN last_name SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_doctors_clinic_license
  ON public.doctors (clinic_id, license_number)
  WHERE clinic_id IS NOT NULL AND license_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_doctors_clinic_id ON public.doctors(clinic_id);

DROP POLICY IF EXISTS "Authenticated users can view doctors" ON public.doctors;
DROP POLICY IF EXISTS "Users can view doctors in their clinic" ON public.doctors;
DROP POLICY IF EXISTS "Users can insert doctors in their clinic" ON public.doctors;
DROP POLICY IF EXISTS "Users can update doctors in their clinic" ON public.doctors;
DROP POLICY IF EXISTS "Clinic admins can delete doctors in their clinic" ON public.doctors;

CREATE POLICY "Users can view doctors in their clinic" ON public.doctors
FOR SELECT TO authenticated
USING (
  clinic_id IS NOT NULL AND clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
);

CREATE POLICY "Users can insert doctors in their clinic" ON public.doctors
FOR INSERT TO authenticated
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles
    WHERE id = auth.uid() AND clinic_id IS NOT NULL
      AND (is_clinic_admin = true OR role IN ('clinic_admin', 'admin'))
  )
);

CREATE POLICY "Users can update doctors in their clinic" ON public.doctors
FOR UPDATE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
)
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
);

CREATE POLICY "Clinic admins can delete doctors in their clinic" ON public.doctors
FOR DELETE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('clinic_admin', 'admin'))
  )
);

-- ---------- PATIENTS: per-clinic MRN ----------
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS patient_number INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS idx_patients_clinic_patient_number
  ON public.patients (clinic_id, patient_number)
  WHERE clinic_id IS NOT NULL AND patient_number IS NOT NULL;

CREATE OR REPLACE FUNCTION public.assign_patient_number()
RETURNS TRIGGER AS $$
DECLARE
  next_n INTEGER;
BEGIN
  IF NEW.clinic_id IS NULL OR NEW.patient_number IS NOT NULL THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(MAX(patient_number), 0) + 1 INTO next_n
  FROM public.patients
  WHERE clinic_id = NEW.clinic_id;
  NEW.patient_number := next_n;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_patient_number ON public.patients;
CREATE TRIGGER trg_assign_patient_number
  BEFORE INSERT ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.assign_patient_number();

-- Backfill patient_number for existing rows (per clinic, stable order)
WITH mx AS (
  SELECT clinic_id, COALESCE(MAX(patient_number), 0)::integer AS mx
  FROM public.patients
  WHERE clinic_id IS NOT NULL
  GROUP BY clinic_id
),
ranked AS (
  SELECT p.id,
    mx.mx + ROW_NUMBER() OVER (PARTITION BY p.clinic_id ORDER BY p.created_at, p.id) AS new_num
  FROM public.patients p
  JOIN mx ON mx.clinic_id = p.clinic_id
  WHERE p.patient_number IS NULL
)
UPDATE public.patients pat
SET patient_number = ranked.new_num
FROM ranked
WHERE pat.id = ranked.id;

-- ---------- APPOINTMENTS: visit type, soft delete ----------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'visit_type') THEN
    CREATE TYPE public.visit_type AS ENUM ('new', 'follow_up');
  END IF;
END $$;

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS visit_type public.visit_type DEFAULT 'new';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date_not_deleted
  ON public.appointments (clinic_id, appointment_date)
  WHERE deleted_at IS NULL;

-- ---------- PROFILES: active flag (revoke access) ----------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
UPDATE public.profiles SET is_active = true WHERE is_active IS NULL;

-- Restrict inactive users from reading clinic data (defense in depth — app should sign out)
-- RLS: add to existing policies via new policies on patients — optional; skip to avoid breaking.

-- ---------- REMINDER queue (cron / Edge) ----------
CREATE TABLE IF NOT EXISTS public.appointment_reminders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  reminder_kind TEXT NOT NULL CHECK (reminder_kind IN ('24h', '1h')),
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  sent_at TIMESTAMPTZ,
  error_code TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (appointment_id, reminder_kind)
);

CREATE INDEX IF NOT EXISTS idx_appointment_reminders_pending
  ON public.appointment_reminders (status, scheduled_for)
  WHERE status = 'pending';

ALTER TABLE public.appointment_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view reminders for their clinic" ON public.appointment_reminders
FOR SELECT TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
);

DROP POLICY IF EXISTS "Staff can insert reminders for their clinic" ON public.appointment_reminders;
CREATE POLICY "Staff can insert reminders for their clinic" ON public.appointment_reminders
FOR INSERT TO authenticated
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
);

DROP POLICY IF EXISTS "Staff can update reminders for their clinic" ON public.appointment_reminders;
CREATE POLICY "Staff can update reminders for their clinic" ON public.appointment_reminders
FOR UPDATE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
)
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
);

-- ---------- get_clinic_stats: count doctors from doctors table ----------
CREATE OR REPLACE FUNCTION public.get_clinic_stats(clinic_uuid UUID DEFAULT NULL)
RETURNS JSON AS $$
DECLARE
  target_clinic_id UUID;
  result JSON;
BEGIN
  target_clinic_id := COALESCE(clinic_uuid, public.get_current_user_clinic());

  IF target_clinic_id IS NULL THEN
    RETURN '{"error": "No clinic associated with user"}'::JSON;
  END IF;

  SELECT json_build_object(
    'clinic_id', target_clinic_id,
    'total_patients', COALESCE(patient_count.count, 0),
    'total_appointments', COALESCE(appointment_count.count, 0),
    'appointments_today', COALESCE(today_appointments.count, 0),
    'total_doctors', COALESCE(doctor_count.count, 0),
    'total_staff', COALESCE(staff_count.count, 0)
  ) INTO result
  FROM (
    SELECT COUNT(*)::bigint AS count FROM public.patients WHERE clinic_id = target_clinic_id
  ) patient_count
  CROSS JOIN (
    SELECT COUNT(*)::bigint AS count FROM public.appointments
    WHERE clinic_id = target_clinic_id AND deleted_at IS NULL
  ) appointment_count
  CROSS JOIN (
    SELECT COUNT(*)::bigint AS count FROM public.appointments
    WHERE clinic_id = target_clinic_id AND deleted_at IS NULL
      AND appointment_date = CURRENT_DATE
  ) today_appointments
  CROSS JOIN (
    SELECT COUNT(*)::bigint AS count FROM public.doctors
    WHERE clinic_id = target_clinic_id AND COALESCE(is_active, true) = true
  ) doctor_count
  CROSS JOIN (
    SELECT COUNT(*)::bigint AS count FROM public.profiles
    WHERE clinic_id = target_clinic_id AND COALESCE(is_active, true) = true
  ) staff_count;

  RETURN result;
EXCEPTION
  WHEN others THEN
    RETURN json_build_object(
      'clinic_id', target_clinic_id,
      'error', SQLERRM
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ---------- Invitation accept for EXISTING auth users (invite after account exists) ----------
CREATE OR REPLACE FUNCTION public.accept_user_invitation(invite_token TEXT)
RETURNS JSONB AS $$
DECLARE
  inv RECORD;
  uid UUID := auth.uid();
  em TEXT;
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = uid AND p.clinic_id IS NOT NULL) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_in_clinic');
  END IF;

  SELECT email INTO em FROM auth.users WHERE id = uid;
  IF em IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_email');
  END IF;

  SELECT * INTO inv
  FROM public.user_invitations
  WHERE invitation_token = invite_token
    AND accepted_at IS NULL
    AND expires_at > NOW()
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_or_expired_token');
  END IF;

  IF lower(trim(inv.email)) <> lower(trim(em)) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'email_mismatch');
  END IF;

  UPDATE public.profiles
  SET
    clinic_id = inv.clinic_id,
    role = inv.role,
    invited_by = inv.invited_by,
    invitation_accepted_at = NOW()
  WHERE id = uid;

  UPDATE public.user_invitations SET accepted_at = NOW() WHERE id = inv.id;

  RETURN jsonb_build_object('ok', true, 'clinic_id', inv.clinic_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.accept_user_invitation(TEXT) TO authenticated;

-- ---------- user_invitations: allow update for marking accepted (definer handles); add DELETE for admin ----------
DROP POLICY IF EXISTS "Clinic admins can delete invitations for their clinic" ON public.user_invitations;
CREATE POLICY "Clinic admins can delete invitations for their clinic" ON public.user_invitations
FOR DELETE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('clinic_admin', 'admin'))
  )
);
