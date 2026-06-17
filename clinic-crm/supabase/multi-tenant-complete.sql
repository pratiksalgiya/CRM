-- =====================================================
-- CLINIC CRM - COMPLETE MULTI-TENANT SCHEMA
-- =====================================================
-- This schema adds multi-tenancy support where each clinic
-- has isolated data and user management capabilities
-- HANDLES: PostgreSQL enum commit requirements properly

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- 1. HANDLE EXISTING USER_ROLE ENUM SAFELY
-- =====================================================

-- Add new enum values one by one and commit between them
-- This handles the PostgreSQL requirement for enum commits

DO $$ 
BEGIN
    -- Add 'clinic_admin' if it doesn't exist
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'clinic_admin' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'user_role')
    ) THEN
        ALTER TYPE user_role ADD VALUE 'clinic_admin';
    END IF;
EXCEPTION
    WHEN others THEN
        RAISE NOTICE 'Could not add clinic_admin to user_role enum';
END $$;

-- Commit the enum addition
COMMIT;

-- Add second enum value
DO $$ 
BEGIN
    -- Add 'super_admin' if it doesn't exist  
    IF NOT EXISTS (
        SELECT 1 FROM pg_enum 
        WHERE enumlabel = 'super_admin' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'user_role')
    ) THEN
        ALTER TYPE user_role ADD VALUE 'super_admin';
    END IF;
EXCEPTION
    WHEN others THEN
        RAISE NOTICE 'Could not add super_admin to user_role enum';
END $$;

-- Commit the second enum addition
COMMIT;

-- =====================================================
-- 2. CLINICS TABLE (Organizations)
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
-- 3. UPDATE PROFILES TABLE FOR MULTI-TENANCY
-- =====================================================

-- Add clinic_id to existing profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS is_clinic_admin BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS can_invite_users BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES public.profiles(id),
ADD COLUMN IF NOT EXISTS invitation_accepted_at TIMESTAMPTZ;

-- =====================================================
-- 4. UPDATE OTHER TABLES FOR MULTI-TENANCY
-- =====================================================

-- Add clinic_id to patients table
ALTER TABLE public.patients 
ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;

-- Add clinic_id to appointments if table exists
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'appointments') THEN
        ALTER TABLE public.appointments 
        ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Add clinic_id to medical_records if table exists
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'medical_records') THEN
        ALTER TABLE public.medical_records 
        ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Add clinic_id to prescriptions if table exists
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'prescriptions') THEN
        ALTER TABLE public.prescriptions 
        ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;
    END IF;
END $$;

-- Add clinic_id to billing if table exists
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'billing') THEN
        ALTER TABLE public.billing 
        ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE CASCADE;
    END IF;
END $$;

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
-- 6. FUNCTIONS FOR MULTI-TENANT OPERATIONS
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
    SELECT COALESCE(is_clinic_admin, false) OR role IN ('clinic_admin', 'admin')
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
    role = 'admin'::user_role,  -- Use existing admin role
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
EXCEPTION
  WHEN others THEN
    -- If appointments table doesn't exist, return simplified stats
    SELECT json_build_object(
      'clinic_id', target_clinic_id,
      'total_patients', COALESCE(patient_count.count, 0),
      'total_appointments', 0,
      'appointments_today', 0,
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
-- 7. UPDATE RLS POLICIES FOR MULTI-TENANCY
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
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('admin', 'clinic_admin'))
  )
)
WITH CHECK (
  id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('admin', 'clinic_admin'))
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
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('admin', 'clinic_admin'))
  )
);

-- Appointment policies with clinic isolation (if table exists)
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'appointments') THEN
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
    END IF;
END $$;

-- User invitation policies
CREATE POLICY "Clinic admins can view invitations for their clinic" ON public.user_invitations
FOR SELECT TO authenticated
USING (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('admin', 'clinic_admin'))
  )
);

CREATE POLICY "Clinic admins can send invitations for their clinic" ON public.user_invitations
FOR INSERT TO authenticated
WITH CHECK (
  clinic_id IN (
    SELECT clinic_id FROM public.profiles 
    WHERE id = auth.uid() AND (is_clinic_admin = true OR role IN ('admin', 'clinic_admin'))
  )
);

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
    -- Regular signup - no clinic assigned yet, use existing 'admin' role
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
      'admin'::user_role  -- Use existing admin role instead of clinic_admin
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

-- Only create appointment indexes if table exists
DO $$ 
BEGIN
    IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'appointments') THEN
        CREATE INDEX IF NOT EXISTS idx_appointments_clinic_id ON public.appointments(clinic_id);
        CREATE INDEX IF NOT EXISTS idx_appointments_clinic_date ON public.appointments(clinic_id, appointment_date);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_invitations_clinic_id ON public.user_invitations(clinic_id);
CREATE INDEX IF NOT EXISTS idx_user_invitations_email ON public.user_invitations(email);
CREATE INDEX IF NOT EXISTS idx_user_invitations_token ON public.user_invitations(invitation_token);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_patients_clinic_phone ON public.patients(clinic_id, phone);
CREATE INDEX IF NOT EXISTS idx_profiles_clinic_role ON public.profiles(clinic_id, role);

-- =====================================================
-- 10. SAMPLE DATA FOR TESTING
-- =====================================================

-- Create a sample clinic for testing (only if no clinics exist)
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
    
    RAISE NOTICE 'Created sample clinic with ID: %', sample_clinic_id;
  END IF;
END $$;

-- =====================================================
-- 11. VERIFY SETUP
-- =====================================================

DO $$
DECLARE
    clinic_count INTEGER;
    profile_count INTEGER;
    patient_count INTEGER;
    enum_values TEXT;
BEGIN
    -- Check tables exist
    SELECT COUNT(*) INTO clinic_count FROM public.clinics;
    SELECT COUNT(*) INTO profile_count FROM public.profiles;
    SELECT COUNT(*) INTO patient_count FROM public.patients;
    
    -- Check enum values
    SELECT string_agg(enumlabel, ', ' ORDER BY enumlabel) INTO enum_values
    FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'user_role');
    
    RAISE NOTICE '';
    RAISE NOTICE '🎯 SETUP VERIFICATION:';
    RAISE NOTICE '  📊 Clinics: % records', clinic_count;
    RAISE NOTICE '  👥 Profiles: % records', profile_count;
    RAISE NOTICE '  🏥 Patients: % records', patient_count;
    RAISE NOTICE '  🔐 User roles: %', enum_values;
    RAISE NOTICE '';
END $$;

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================

DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '✅ MULTI-TENANT SCHEMA SETUP COMPLETE!';
  RAISE NOTICE '';
  RAISE NOTICE '🏢 Features Added:';
  RAISE NOTICE '  - Clinics table for organization management';
  RAISE NOTICE '  - Multi-tenant user profiles with clinic association';
  RAISE NOTICE '  - Clinic-scoped RLS policies for data isolation';
  RAISE NOTICE '  - User invitation system';
  RAISE NOTICE '  - Clinic statistics functions';
  RAISE NOTICE '';
  RAISE NOTICE '📋 Next Steps:';
  RAISE NOTICE '  1. FIRST: Reactivate your Supabase project if still paused';
  RAISE NOTICE '  2. Test login at http://localhost:3000';
  RAISE NOTICE '  3. Create your clinic (first user becomes admin)';
  RAISE NOTICE '  4. Register patients (they will be clinic-scoped)';
  RAISE NOTICE '  5. Check dashboard for real clinic statistics';
  RAISE NOTICE '';
  RAISE NOTICE '🚨 IMPORTANT: Your Supabase project appears paused!';
  RAISE NOTICE '   Visit https://supabase.com/dashboard and click "Restore"';
  RAISE NOTICE '';
  RAISE NOTICE '🎯 Your multi-tenant clinic CRM is ready!';
  RAISE NOTICE '';
END $$;


