import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL ??
  "https://mhwpgpwdeqgfitcnydcp.supabase.co";
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ??
  "sb_publishable_mBijrbzwlDM_K_HUukRxyw_IohZX0M5";

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    // Keep desktop sessions scoped to the current browser tab.
    storage: {
      getItem: (key) => typeof window === 'undefined' ? null : window.sessionStorage.getItem(key),
      setItem: (key, value) => { if (typeof window !== 'undefined') window.sessionStorage.setItem(key, value); },
      removeItem: (key) => { if (typeof window !== 'undefined') window.sessionStorage.removeItem(key); },
    },
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
