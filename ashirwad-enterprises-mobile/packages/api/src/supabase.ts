import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://kpnvvrmvwfztkfxdsrrb.supabase.co';
export const SUPABASE_SERVICE_ROLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbnZ2cm12d2Z6dGtmeGRzcnJiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NjM3MjY3NCwiZXhwIjoyMDgxOTQ4Njc0fQ.JkDn1fz0mYOqmJOx6vlxjEXgt3AtPfZ8z9wurh9mi2Q';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbnZ2cm12d2Z6dGtmeGRzcnJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYzNzI2NzQsImV4cCI6MjA4MTk0ODY3NH0.HPoPHFReZRvQ05RZJa9Rc2CGq6cgrCSinMsJU_Sl2jk';

export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: true,
  },
});
