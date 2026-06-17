import type { SupabaseClient } from '@supabase/supabase-js'

const STORAGE_KEY = 'clinicCrm.activeClinicId'

export function readStoredActiveClinicId(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(STORAGE_KEY)
}

export function writeStoredActiveClinicId(id: string | null) {
  if (typeof window === 'undefined') return
  if (id) window.localStorage.setItem(STORAGE_KEY, id)
  else window.localStorage.removeItem(STORAGE_KEY)
}

/**
 * Resolves which clinic_id to scope client queries to.
 * For super_admin: persisted choice, then profile home clinic, then first clinic in the project.
 */
export async function resolveClinicContextId(
  supabase: SupabaseClient,
  userId: string
): Promise<string | null> {
  const { data: prof, error } = await supabase
    .from('profiles')
    .select('clinic_id, role')
    .eq('id', userId)
    .single()

  if (error || !prof) return null
  if (prof.role !== 'super_admin') return prof.clinic_id

  const stored = readStoredActiveClinicId()
  if (stored) return stored
  if (prof.clinic_id) return prof.clinic_id

  const { data: rows } = await supabase.from('clinics').select('id').order('name').limit(1)
  const first = rows?.[0]?.id ?? null
  if (first) writeStoredActiveClinicId(first)
  return first
}
