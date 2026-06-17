-- Fix signup "Database error saving new user" when no invitation exists.
-- Cause: handle_new_user used `IF invitation_record IS NOT NULL` after SELECT INTO;
-- with zero rows, PL/pgSQL can still treat the RECORD as non-null and take the
-- invitation branch, inserting NULLs into NOT NULL columns.
--
-- Run once in Supabase SQL Editor (any project that already applied multi-tenant-schema-fixed.sql).

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  invitation_record RECORD;
BEGIN
  SELECT * INTO invitation_record
  FROM public.user_invitations
  WHERE email = NEW.email
    AND expires_at > NOW()
    AND accepted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND THEN
    INSERT INTO public.profiles (id, email, full_name, role, clinic_id, invited_by, invitation_accepted_at)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
      invitation_record.role,
      invitation_record.clinic_id,
      invitation_record.invited_by,
      NOW()
    );

    UPDATE public.user_invitations
    SET accepted_at = NOW()
    WHERE id = invitation_record.id;
  ELSE
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
      'clinic_admin'::user_role
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
