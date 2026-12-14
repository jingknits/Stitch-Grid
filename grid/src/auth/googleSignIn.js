// "Continue with Google".
//
// Preferred path: a small popup window. Google sends it back to
// /auth-callback.html, which posts the one-time ?code= to this window and
// closes. We exchange the code here (this window's storage holds the PKCE
// verifier), so the chart behind the popup is never reloaded and unsaved
// work survives.
//
// Fallback (popup blocked): the whole page goes to Google and comes back to
// the app; supabase-js picks the ?code= up on load (detectSessionInUrl).
// That reload loses unsaved work, so the caller confirms first.

import { supabase } from "./supabaseClient";

const MESSAGE_TYPE = "stitchgrid-oauth";

function callbackUrl() {
  return new URL("auth-callback.html", window.location.origin + import.meta.env.BASE_URL).href;
}
function appUrl() {
  return window.location.origin + window.location.pathname;
}

// Must be called straight from a click handler so the popup isn't blocked.
// Resolves when signed in; rejects with an Error on failure. Resolves to
// "redirecting" if it fell back to a full-page redirect.
export async function signInWithGoogle({ confirmLeavePage } = {}) {
  const w = 480, h = 640;
  const left = Math.max(0, window.screenX + (window.outerWidth - w) / 2);
  const top = Math.max(0, window.screenY + (window.outerHeight - h) / 2);
  // Open synchronously (before any await) — browsers only allow popups
  // that start directly from the user's click.
  const popup = window.open("", "stitchgrid-google-signin", `width=${w},height=${h},left=${left},top=${top}`);

  if (!popup) {
    if (confirmLeavePage && !confirmLeavePage()) throw new Error("cancelled");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: appUrl() },
    });
    if (error) throw error;
    return "redirecting";
  }

  try { popup.document.title = "Signing in…"; } catch { /* ignore */ }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(), skipBrowserRedirect: true },
  });
  if (error || !data?.url) {
    popup.close();
    throw error || new Error("Couldn't start Google sign-in.");
  }
  popup.location.href = data.url;

  const result = await new Promise((resolve, reject) => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin || e.source !== popup) return;
      if (!e.data || e.data.type !== MESSAGE_TYPE) return;
      cleanup();
      resolve(e.data);
    };
    const timer = setInterval(() => {
      if (popup.closed) {
        cleanup();
        reject(new Error("cancelled"));
      }
    }, 500);
    function cleanup() {
      window.removeEventListener("message", onMessage);
      clearInterval(timer);
    }
    window.addEventListener("message", onMessage);
  });

  if (result.error) throw new Error(result.error_description || result.error);
  if (!result.code) throw new Error("Google sign-in didn't return a code.");
  const { error: exErr } = await supabase.auth.exchangeCodeForSession(
    result.code,
    data.flowId ? { flowId: data.flowId } : undefined,
  );
  if (exErr) throw exErr;
  return "signed-in";
}
