// Small shared building blocks for the account popups, styled to match the
// app's existing modals (ResetModal, HelpModal, ReportIssueModal).

import { useEffect } from "react";

export const COLORS = {
  card: "#E7E8EC",
  border: "#EEEEF2",
  text: "#1E1E1E",
  textMid: "#4B4B4B",
  textDim: "#8A8A8A",
  accent: "#007ACC",
  danger: "#C42B1C",
  white: "#FFFFFF",
};

// Centered card over a dimmed page. Escape or a click on the dimmed area
// calls onClose (unless `locked`, e.g. while a request is running).
export function Modal({ onClose, locked, width = 360, children, label }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !locked) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, locked]);

  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget && !locked) onClose(); }}
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
        display: "flex", alignItems: "center", justifyContent: "center", zIndex: 400,
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={{
          position: "relative",
          background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 12,
          padding: "28px 28px 24px", width, maxWidth: "calc(100vw - 32px)",
          maxHeight: "calc(100vh - 48px)", overflowY: "auto", boxSizing: "border-box",
          boxShadow: "0 10px 40px rgba(0,0,0,0.25)", textAlign: "left", lineHeight: 1.4,
        }}
      >
        <button
          onClick={onClose}
          disabled={locked}
          aria-label="Close"
          title="Close"
          style={{
            position: "absolute", top: 10, right: 10, width: 28, height: 28,
            display: "flex", alignItems: "center", justifyContent: "center",
            background: "transparent", border: "none", borderRadius: 6,
            cursor: locked ? "default" : "pointer", color: COLORS.textDim,
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
        {children}
      </div>
    </div>
  );
}

export function Title({ children, sub }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ color: COLORS.text, fontSize: 18, fontWeight: 400 }}>{children}</div>
      {sub && <div style={{ color: COLORS.textDim, fontSize: 12, marginTop: 6, lineHeight: 1.5 }}>{sub}</div>}
    </div>
  );
}

// variant: "primary" (blue) | "secondary" (white) | "danger" (red) | "link"
export function Button({ variant = "secondary", children, style, busy, disabled, ...rest }) {
  const base = {
    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
    width: "100%", padding: "9px 14px", borderRadius: 6, fontSize: 13,
    fontFamily: "inherit", fontWeight: 400, boxSizing: "border-box",
    cursor: disabled || busy ? "default" : "pointer",
    opacity: disabled ? 0.55 : 1,
  };
  const variants = {
    primary: { background: COLORS.accent, color: COLORS.white, border: "none" },
    secondary: { background: COLORS.white, color: COLORS.text, border: "1px solid #D6D7DB" },
    danger: { background: COLORS.danger, color: COLORS.white, border: "none" },
    link: { background: "transparent", color: COLORS.accent, border: "none", width: "auto", padding: "4px 0", fontSize: 12 },
  };
  return (
    <button disabled={disabled || busy} style={{ ...base, ...variants[variant], ...style }} {...rest}>
      {busy ? "Please wait…" : children}
    </button>
  );
}

export function TextInput({ label, style, inputRef, ...rest }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {label && <span style={{ color: COLORS.textMid, fontSize: 12 }}>{label}</span>}
      <input
        ref={inputRef}
        {...rest}
        style={{
          width: "100%", padding: "8px 10px", background: COLORS.white,
          border: "1px solid #D6D7DB", borderRadius: 6, color: COLORS.text,
          fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box",
          ...style,
        }}
      />
    </label>
  );
}

export function ErrorText({ children }) {
  if (!children) return null;
  return <div role="alert" style={{ color: COLORS.danger, fontSize: 12, lineHeight: 1.5 }}>{children}</div>;
}

export function InfoText({ children }) {
  if (!children) return null;
  return <div style={{ color: COLORS.textMid, fontSize: 12, lineHeight: 1.5 }}>{children}</div>;
}

export function Divider({ label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, color: COLORS.textDim, fontSize: 11 }}>
      <div style={{ flex: 1, height: 1, background: "#D6D7DB" }} />
      {label}
      <div style={{ flex: 1, height: 1, background: "#D6D7DB" }} />
    </div>
  );
}

export function SectionLabel({ children }) {
  return (
    <div style={{ color: COLORS.accent, fontSize: 12, letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
      {children}
    </div>
  );
}

// Generic key outline (passkeys).
export function KeyIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M10.5 1a4.5 4.5 0 0 0-4.36 5.62L1.15 11.6a.5.5 0 0 0-.15.36V14.5a.5.5 0 0 0 .5.5H4a.5.5 0 0 0 .5-.5V13.5h1a.5.5 0 0 0 .5-.5V12h1a.5.5 0 0 0 .35-.15l1.03-1.02A4.5 4.5 0 1 0 10.5 1zm0 1a3.5 3.5 0 1 1-1.12 6.82.5.5 0 0 0-.51.12L7.8 10.99H6.5a.5.5 0 0 0-.5.5v1h-1a.5.5 0 0 0-.5.5v1H2v-1.83l5.03-5.02a.5.5 0 0 0 .12-.51A3.5 3.5 0 0 1 10.5 2zm1 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"
      />
    </svg>
  );
}
