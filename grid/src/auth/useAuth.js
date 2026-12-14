import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

// Current Supabase user (or null). `loading` is true until the stored
// session (if any) has been restored on page load.
export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!supabase);

  useEffect(() => {
    if (!supabase) return undefined;
    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
      // After the full-page Google fallback the URL still carries ?code=…
      // (already exchanged by now) — tidy it away without reloading.
      const u = new URL(window.location.href);
      if (u.searchParams.has("code") || u.searchParams.has("sb_flow_id") || u.searchParams.has("error_description")) {
        ["code", "sb_flow_id", "error", "error_code", "error_description", "state"].forEach((k) => u.searchParams.delete(k));
        window.history.replaceState(null, "", u.pathname + u.search + u.hash);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}

// Display helpers shared by the top-bar button and settings.
export function userDisplayName(user) {
  const m = user?.user_metadata || {};
  return m.full_name || m.name || user?.email || "Account";
}
export function userAvatarUrl(user) {
  const m = user?.user_metadata || {};
  return m.avatar_url || m.picture || null;
}
export function userInitial(user) {
  const s = (user?.email || userDisplayName(user) || "?").trim();
  return s.charAt(0).toUpperCase();
}
export function hasGoogleIdentity(user) {
  return !!user?.identities?.some((i) => i.provider === "google");
}
