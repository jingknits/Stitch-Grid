// Supabase client for StitchGrid accounts (web only for now).
//
// Configured from .env.local (see .env.example). If the URL/key are missing,
// or we're inside the Electron desktop app, `supabase` is null and every
// account control stays hidden — the app works exactly as before.

import { createClient } from "@supabase/supabase-js";
import { IS_ELECTRON } from "../constants";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Desktop sign-in needs a browser hand-off (stitchgrid:// link), planned for
// a later step, so accounts are switched off there for now.
export const AUTH_ENABLED = !IS_ELECTRON && !!url && !!key;

// Shows the Sign in / account button in the top bar. Off until accounts
// launch: everything else (client, sign-in flows, settings, delete-account)
// stays in place — set this to true to bring the button back.
export const SHOW_ACCOUNT_BUTTON = false;

export const supabase = AUTH_ENABLED
  ? createClient(url, key, {
      auth: {
        // PKCE: Google sends back a one-time ?code= that only this browser
        // (which holds the matching verifier) can exchange for a session.
        flowType: "pkce",
        persistSession: true,
        autoRefreshToken: true,
        // Handles the full-page Google fallback, which returns to the app
        // itself with ?code=. The popup flow returns to auth-callback.html.
        detectSessionInUrl: true,
      },
    })
  : null;

// True when this browser can create/use passkeys at all.
export const PASSKEYS_SUPPORTED =
  typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";

// Turns Supabase / WebAuthn errors into something a person can act on.
export function friendlyAuthError(err) {
  if (!err) return "";
  const code = err.code || err.error_code || "";
  const msg = err.message || String(err);
  if (err.name === "NotAllowedError" || /not allowed|cancel|abort/i.test(msg) || code === "ERROR_CEREMONY_ABORTED") {
    return "Passkey request was cancelled.";
  }
  switch (code) {
    case "otp_expired": return "That code has expired or is incorrect. Request a new one.";
    case "over_email_send_rate_limit": return "Too many emails sent. Please wait a minute and try again.";
    case "over_request_rate_limit": return "Too many attempts. Please wait a moment and try again.";
    case "passkey_disabled": return "Passkey sign-in isn't turned on yet.";
    case "webauthn_credential_not_found": return "That passkey isn't linked to a StitchGrid account.";
    case "webauthn_credential_exists": return "This passkey is already added to your account.";
    case "webauthn_challenge_expired": return "The passkey request timed out. Please try again.";
    case "too_many_passkeys": return "You've reached the maximum number of passkeys. Remove one first.";
    case "email_not_confirmed": return "Please confirm your email first.";
    case "user_banned": return "This account has been suspended.";
    default: break;
  }
  if (/failed to fetch|network/i.test(msg)) return "Can't reach the server. Check your connection and try again.";
  return msg;
}
