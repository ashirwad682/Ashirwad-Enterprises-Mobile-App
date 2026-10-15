import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || 'https://kpnvvrmvwfztkfxdsrrb.supabase.co').trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbnZ2cm12d2Z6dGtmeGRzcnJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYzNzI2NzQsImV4cCI6MjA4MTk0ODY3NH0.HPoPHFReZRvQ05RZJa9Rc2CGq6cgrCSinMsJU_Sl2jk').trim()

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
	auth: {
		persistSession: true,
		autoRefreshToken: true,
		detectSessionInUrl: true
	}
})
