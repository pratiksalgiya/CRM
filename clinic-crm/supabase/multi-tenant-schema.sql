-- =====================================================
-- CLINIC CRM - MULTI-TENANT SCHEMA
-- =====================================================
-- This schema adds multi-tenancy support where each clinic
-- has isolated data and user management capabilities

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- 1. CLINICS TABLE (Organizations)
-- =====================================================

CREATE TABLE IF NOT EXISTS public.clinics (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  phone TEXT,
  email TEXT,
  website TEXT,
  logo_url TEXT,
  settings JSONB DEFAULT '{}',
  subscription_plan TEXT DEFAULT 'free' CHECK (subscription_plan IN ('free', 'basic', 'premium', 'enterprise')),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on clinics
ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 2. UPDATE PROFILES TABLE FOR MULTI-TENANCY
-- =====================================================

-- Add clinic_id to existing profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS is_clinic_admin BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS can_invite_users BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES public.profiles(id),
ADD COLUMN IF NOT EXISTS invitation_accepted_at TIMESTAMPTZ;

-- Update user roles to be more specific
DROP TYPE IF EXISTS user_role CASCADE;
CREATE TYPE user_role AS ENUM (
  'super_admin',    -- Platform admin (across all clinics)
  'clinic_admin',   -- Admin of a specific clinic
  'doctor',         -- Doctor within a clinic
  'nurse',          -- Nurse within a clinic
  'receptionist'    -- Receptionist within a clinic
);

-- Update profiles table role column
ALTER TABLE public.profiles 
ALTER COLUMN role TYPE user_role USING role::text::user_role;

-- =====================================================
-- 3. UPDATE PATIENTS TABLE FOR MULTI-TENANCY
-- =====================================================

-- Add clinic_id to patients table
ALTER TABLE public.patients 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;

-- Update patients to ensure clinic_id is NOT NULL for new records
-- (Existing records will need to be migrated separately)

-- =====================================================
-- 4. UPDATE OTHER TABLES FOR MULTI-TENANCY
-- =====================================================

-- Add clinic_id to appointments if not exists
ALTER TABLE public.appointments 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;

-- Add clinic_id to medical_records if not exists
ALTER TABLE public.medical_records 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;

-- Add clinic_id to prescriptions if not exists
ALTER TABLE public.prescriptions 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;

-- Add clinic_id to billing if not exists
ALTER TABLE public.billing 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;

-- =====================================================
-- 5. USER INVITATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.user_invitations (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE NOT NULL,
  email TEXT NOT NULL,
  role user_role NOT NULL,
  invited_by UUID REFERENCES public.profiles(id) NOT NULL,
  invitation_token TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on invitations
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 6. UPDATE RLS POLICIES FOR MULTI-TENANCY
-- =====================================================

-- Drop existing policies to recreate them with clinic context
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

-- Profiles policies with clinic context
CREATE POLICY "Users can view profiles in their clinic" ON public.profiles
FOR SELECT TO authenticated
USING (
  -- Users can see their own profile
  id = auth.uid() OR
  -- Users can see other profiles in their clinic
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND clinic_id IS NOT NULL
  )
);

CREATE POLICY "Users can update their own profile" ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Clinic policies
CREATE POLICY "Users can view their own clinic" ON public.clinics
FOR SELECT TO authenticated
USING (
  id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Clinic admins can update their clinic" ON public.clinics
FOR UPDATE TO authenticated
USING (
  id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role = 'clinic_admin')
  )
)
WITH CHECK (
  id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role = 'clinic_admin')
  )
);

-- Drop existing patient policies
DROP POLICY IF EXISTS "Authenticated users can view all patients" ON public.patients;
DROP POLICY IF EXISTS "Authenticated users can insert patients" ON public.patients;
DROP POLICY IF EXISTS "Authenticated users can update patients" ON public.patients;
DROP POLICY IF EXISTS "Authenticated users can delete patients" ON public.patients;

-- Patient policies with clinic isolation
CREATE POLICY "Users can view patients in their clinic" ON public.patients
FOR SELECT TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can insert patients in their clinic" ON public.patients
FOR INSERT TO authenticated
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can update patients in their clinic" ON public.patients
FOR UPDATE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
)
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Clinic admins can delete patients in their clinic" ON public.patients
FOR DELETE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role = 'clinic_admin')
  )
);

-- Appointment policies with clinic isolation
DROP POLICY IF EXISTS "Authenticated users can view all appointments" ON public.appointments;
DROP POLICY IF EXISTS "Authenticated users can insert appointments" ON public.appointments;
DROP POLICY IF EXISTS "Authenticated users can update appointments" ON public.appointments;
DROP POLICY IF EXISTS "Authenticated users can delete appointments" ON public.appointments;

CREATE POLICY "Users can view appointments in their clinic" ON public.appointments
FOR SELECT TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can insert appointments in their clinic" ON public.appointments
FOR INSERT TO authenticated
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can update appointments in their clinic" ON public.appointments
FOR UPDATE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
)
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

CREATE POLICY "Users can delete appointments in their clinic" ON public.appointments
FOR DELETE TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid()
  )
);

-- User invitation policies
CREATE POLICY "Clinic admins can view invitations for their clinic" ON public.user_invitations
FOR SELECT TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role = 'clinic_admin')
  )
);

CREATE POLICY "Clinic admins can send invitations for their clinic" ON public.user_invitations
FOR INSERT TO authenticated
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role = 'clinic_admin')
  )
);

-- =====================================================
-- 7. FUNCTIONS FOR MULTI-TENANT OPERATIONS
-- =====================================================

-- Function to get current user's clinic
CREATE OR REPLACE FUNCTION public.get_current_user_clinic()
RETURNS UUID AS $$
BEGIN
  RETURN (
    SELECT clinic_id 
    FROM public.profiles 
    WHERE id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user is clinic admin
CREATE OR REPLACE FUNCTION public.is_clinic_admin(user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    SELECT COALESCE(is_clinic_admin, false) OR role = 'clinic_admin'
    FROM public.profiles 
    WHERE id = user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to create a new clinic with first admin
CREATE OR REPLACE FUNCTION public.create_clinic_with_admin(
  clinic_name TEXT,
  admin_user_id UUID,
  clinic_details JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
  new_clinic_id UUID;
BEGIN
  -- Insert new clinic
  INSERT INTO public.clinics (name, settings)
  VALUES (clinic_name, clinic_details)
  RETURNING id INTO new_clinic_id;
  
  -- Update user profile to be admin of this clinic
  UPDATE public.profiles 
  SET 
    clinic_id = new_clinic_id,
    role = 'clinic_admin',
    is_clinic_admin = true
  WHERE id = admin_user_id;
  
  RETURN new_clinic_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get clinic statistics
CREATE OR REPLACE FUNCTION public.get_clinic_stats(clinic_uuid UUID DEFAULT NULL)
RETURNS JSON AS $$
DECLARE
  target_clinic_id UUID;
  result JSON;
BEGIN
  -- Use provided clinic_id or get current user's clinic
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
    SELECT COUNT(*) as count 
    FROM public.patients 
    WHERE clinic_id = target_clinic_id
  ) patient_count
  CROSS JOIN (
    SELECT COUNT(*) as count 
    FROM public.appointments 
    WHERE clinic_id = target_clinic_id
  ) appointment_count
  CROSS JOIN (
    SELECT COUNT(*) as count 
    FROM public.appointments 
    WHERE clinic_id = target_clinic_id 
    AND DATE(appointment_date) = CURRENT_DATE
  ) today_appointments
  CROSS JOIN (
    SELECT COUNT(*) as count 
    FROM public.profiles 
    WHERE clinic_id = target_clinic_id 
    AND role = 'doctor'
  ) doctor_count
  CROSS JOIN (
    SELECT COUNT(*) as count 
    FROM public.profiles 
    WHERE clinic_id = target_clinic_id
  ) staff_count;
  
  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 8. UPDATED AUTO-PROFILE CREATION
-- =====================================================

-- Update the existing handle_new_user function to support clinic assignment
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  invitation_record RECORD;
BEGIN
  -- Check if user was invited to a clinic
  SELECT * INTO invitation_record
  FROM public.user_invitations
  WHERE email = NEW.email 
  AND expires_at > NOW()
  AND accepted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1;
  
  IF FOUND THEN
    -- User was invited to a clinic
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
    
    -- Mark invitation as accepted
    UPDATE public.user_invitations
    SET accepted_at = NOW()
    WHERE id = invitation_record.id;
  ELSE
    -- Regular signup - no clinic assigned yet
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
      'clinic_admin'::user_role  -- First user becomes clinic admin
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 9. INDEXES FOR PERFORMANCE
-- =====================================================

-- Clinic-related indexes
CREATE INDEX IF NOT EXISTS idx_profiles_clinic_id ON public.profiles(clinic_id);
CREATE INDEX IF NOT EXISTS idx_patients_clinic_id ON public.patients(clinic_id);
CREATE INDEX IF NOT EXISTS idx_appointments_clinic_id ON public.appointments(clinic_id);
CREATE INDEX IF NOT EXISTS idx_user_invitations_clinic_id ON public.user_invitations(clinic_id);
CREATE INDEX IF NOT EXISTS idx_user_invitations_email ON public.user_invitations(email);
CREATE INDEX IF NOT EXISTS idx_user_invitations_token ON public.user_invitations(invitation_token);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_patients_clinic_phone ON public.patients(clinic_id, phone);
CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON public.appointments(clinic_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_profiles_clinic_role ON public.profiles(clinic_id, role);

-- =====================================================
-- 10. SAMPLE DATA FOR TESTING
-- =====================================================

-- Create a sample clinic for testing
DO $$
DECLARE
  sample_clinic_id UUID;
BEGIN
  -- Only create if no clinics exist
  IF NOT EXISTS (SELECT 1 FROM public.clinics LIMIT 1) THEN
    INSERT INTO public.clinics (name, description, phone, email)
    VALUES (
      'Sample Medical Center',
      'A sample clinic for testing the multi-tenant system',
      '+1-555-0123',
      'admin@sampleclinic.com'
    )
    RETURNING id INTO sample_clinic_id;
    
    -- Note: Actual user profiles will be created by the trigger
    -- when users sign up or are invited
  END IF;
END $$;

-- =====================================================
-- MIGRATION NOTES
-- =====================================================
-- 
-- After running this schema:
-- 1. Existing users will need to be assigned to clinics
-- 2. Existing patients will need clinic_id populated
-- 3. Dashboard queries need to be updated to use clinic context
-- 4. Frontend needs clinic selection/creation flow
-- 
-- =====================================================


