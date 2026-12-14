// Sign in / create account popup.
//
// One screen for both: an email that has never been used creates a new
// account the first time its code is verified. Methods:
//   • Continue with Google (popup; see src/auth/googleSignIn.js)
//   • Sign in with a passkey (only for accounts that already added one)
//   • Email a 6-digit code → type it in

import { useEffect, useRef, useState } from "react";
import { supabase, PASSKEYS_SUPPORTED, friendlyAuthError } from "../../auth/supabaseClient";
import { signInWithGoogle } from "../../auth/googleSignIn";
import { Modal, Title, Button, TextInput, ErrorText, InfoText, Divider, KeyIcon, COLORS } from "./ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_SECONDS = 60; // Supabase allows one code per email per 60 s by default

export default function AuthModal({ onClose, dirtyRef }) {
  const [step, setStep] = useState("start"); // "start" | "code"
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(null); // null | "google" | "passkey" | "email" | "verify"
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef(null);

  // Countdown for "Resend code".
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const run = async (kind, fn) => {
    setError("");
    setBusy(kind);
    try {
      await fn();
    } catch (err) {
      if (err?.message !== "cancelled") setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = () =>
    run("google", async () => {
      const result = await signInWithGoogle({
        confirmLeavePage: () =>
          !dirtyRef?.current ||
          window.confirm(
            "Your browser blocked the Google sign-in window, so this page has to go to Google instead. " +
            "Unsaved changes to this chart will be lost. Continue?"
          ),
      });
      if (result === "signed-in") onClose();
    });

  const handlePasskey = () =>
    run("passkey", async () => {
      const { error: err } = await supabase.auth.signInWithPasskey();
      if (err) throw err;
      onClose();
    });

  const sendCode = (e) => {
    e?.preventDefault();
    const addr = email.trim();
    if (!EMAIL_RE.test(addr)) {
      setError("Please enter a valid email address.");
      return;
    }
    run("email", async () => {
      const { error: err } = await supabase.auth.signInWithOtp({
        email: addr,
        options: { shouldCreateUser: true },
      });
      if (err) throw err;
      setEmail(addr);
      setCode("");
      setStep("code");
      setResendIn(RESEND_SECONDS);
    });
  };

  const verifyCode = (e) => {
    e?.preventDefault();
    const token = code.replace(/\s+/g, "");
    if (!/^\d{6,10}$/.test(token)) {
      setError("Enter the code from the email.");
      return;
    }
    run("verify", async () => {
      const { error: err } = await supabase.auth.verifyOtp({ email, token, type: "email" });
      if (err) throw err;
      onClose();
    });
  };

  const locked = busy === "verify" || busy === "email";

  return (
    <Modal onClose={onClose} locked={locked} label="Sign in to StitchGrid">
      {step === "start" ? (
        <>
          <Title sub="Sign in or create a free account. You can keep using StitchGrid without one.">
            Sign in to StitchGrid
          </Title>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Button onClick={handleGoogle} busy={busy === "google"} disabled={!!busy && busy !== "google"}>
              Continue with Google
            </Button>
            {PASSKEYS_SUPPORTED && (
              <Button onClick={handlePasskey} busy={busy === "passkey"} disabled={!!busy && busy !== "passkey"}>
                <KeyIcon /> Sign in with a passkey
              </Button>
            )}
            <div style={{ margin: "6px 0" }}><Divider label="or" /></div>
            <form onSubmit={sendCode} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <TextInput
                label="Email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={!!busy}
              />
              <Button type="submit" variant="primary" busy={busy === "email"} disabled={!!busy && busy !== "email"}>
                Email me a sign-in code
              </Button>
            </form>
            <ErrorText>{error}</ErrorText>
            <div style={{ color: COLORS.textDim, fontSize: 11, lineHeight: 1.5, marginTop: 4 }}>
              New here? Entering your email creates your account. Passkeys can be added in Account settings
              after you sign in.
            </div>
          </div>
        </>
      ) : (
        <>
          <Title sub={<>We sent a code to <span style={{ color: COLORS.text }}>{email}</span>. It expires in 1 hour.</>}>
            Check your email
          </Title>
          <form onSubmit={verifyCode} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <TextInput
              label="Sign-in code"
              inputRef={codeRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="123456"
              disabled={busy === "verify"}
              style={{ letterSpacing: 4, fontSize: 18, textAlign: "center" }}
            />
            <Button type="submit" variant="primary" busy={busy === "verify"}>
              Sign in
            </Button>
            <ErrorText>{error}</ErrorText>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2 }}>
              <Button
                variant="link"
                type="button"
                onClick={() => { setStep("start"); setError(""); }}
                disabled={!!busy}
              >
                Use a different email
              </Button>
              <Button
                variant="link"
                type="button"
                onClick={sendCode}
                disabled={!!busy || resendIn > 0}
              >
                {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
              </Button>
            </div>
            <InfoText>Can't find it? Check your spam folder.</InfoText>
          </form>
        </>
      )}
    </Modal>
  );
}
