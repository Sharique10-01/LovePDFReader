import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && anonKey)

// Placeholder values keep the app booting so it can show a "not configured" message.
export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing-key')

export type Role = 'admin' | 'reader'

export interface Profile {
  id: string
  email: string
  full_name: string | null
  role: Role
  status: 'active' | 'disabled'
  storage_limit_bytes: number
}
