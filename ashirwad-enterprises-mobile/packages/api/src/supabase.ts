import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://kpnvvrmvwfztkfxdsrrb.supabase.co';
export const SUPABASE_SERVICE_ROLE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbnZ2cm12d2Z6dGtmeGRzcnJiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NjM3MjY3NCwiZXhwIjoyMDgxOTQ4Njc0fQ.JkDn1fz0mYOqmJOx6vlxjEXgt3AtPfZ8z9wurh9mi2Q';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbnZ2cm12d2Z6dGtmeGRzcnJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjYzNzI2NzQsImV4cCI6MjA4MTk0ODY3NH0.HPoPHFReZRvQ05RZJa9Rc2CGq6cgrCSinMsJU_Sl2jk';

let FileSystem: typeof import('expo-file-system') | null = null;
try {
  FileSystem = require('expo-file-system');
} catch (_) {}

const AUTH_STORE_FILE = '.ashirwad_supabase_auth.json';
const memoryAuthMap = new Map<string, string>();
let writeChain: Promise<void> = Promise.resolve();

function getStorePath(): string | null {
  try {
    if (FileSystem?.documentDirectory) {
      return `${FileSystem.documentDirectory}${AUTH_STORE_FILE}`;
    }
  } catch (_) {}
  return null;
}

async function readStoreFile(): Promise<Record<string, string>> {
  const path = getStorePath();
  if (!path || !FileSystem) return {};
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return {};
    const raw = await FileSystem.readAsStringAsync(path);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

async function mutateStoreFile(mutator: (data: Record<string, string>) => void): Promise<void> {
  writeChain = writeChain
    .then(async () => {
      const path = getStorePath();
      if (!path || !FileSystem) return;
      const data = await readStoreFile();
      mutator(data);
      await FileSystem.writeAsStringAsync(path, JSON.stringify(data));
    })
    .catch(() => {});
  return writeChain;
}

// Persistent React Native storage adapter for Supabase Auth & PKCE code_verifier
// Avoids SecureStore's 2048-byte limit on large Google OAuth JWT session payloads.
export const supabaseAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (memoryAuthMap.has(key)) {
      return memoryAuthMap.get(key) ?? null;
    }
    const disk = await readStoreFile();
    if (typeof disk[key] === 'string') {
      memoryAuthMap.set(key, disk[key]);
      return disk[key];
    }
    return null;
  },
  async setItem(key: string, value: string): Promise<void> {
    memoryAuthMap.set(key, value);
    await mutateStoreFile((data) => {
      data[key] = value;
    });
  },
  async removeItem(key: string): Promise<void> {
    memoryAuthMap.delete(key);
    await mutateStoreFile((data) => {
      delete data[key];
    });
  },
};

// Service-role client for backend-mirrored database & admin queries (never overridden by user JWT)
export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

// Persistent user authentication client for Google OAuth, PKCE, and session refresh
export const supabaseAuth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: supabaseAuthStorage,
    storageKey: 'ashirwad-mobile-supabase-auth',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
