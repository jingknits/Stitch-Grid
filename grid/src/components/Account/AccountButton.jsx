// Account control at the far right of the top bar (web only for now).
//   Signed out → "Sign in" button → sign-in popup.
//   Signed in  → avatar → menu: name/email, Account settings, Sign out.
// Renders nothing when accounts aren't configured or in the desktop app.

import { useEffect, useRef, useState } from "react";
import { AUTH_ENABLED, supabase } from "../../auth/supabaseClient";
import { useAuth, userDisplayName } from "../../auth/useAuth";
import AuthModal from "./AuthModal";
import AccountSettingsModal from "./AccountSettingsModal";
import Avatar from "./Avatar";

export default function AccountButton(props) {
  if (!AUTH_ENABLED) return null;
  return <AccountButtonInner {...props} />;
}

function MenuItem({ children, onClick }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      role="menuitem"
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "block", width: "100%", textAlign: "left", padding: "7px 14px",
        background: hov ? "#D6D7DB" : "transparent", border: "none",
        color: "#1E1E1E", fontSize: 13, fontFamily: "inherit", cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}

function AccountButtonInner({ dirtyRef }) {
  const { user, loading } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState(null); // null | "auth" | "settings"
  const [hov, setHov] = useState(false);
  const wrapRef = useRef(null);

  // Close the menu on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // If the user signs out (here or in another tab), drop the settings popup.
  useEffect(() => {
    if (!user && modal === "settings") setModal(null);
  }, [user, modal]);

  // Keep the slot the same width while the saved session is restored, so
  // the mode buttons don't jump.
  if (loading) return <div style={{ width: 28, height: 28 }} />;

  return (
    <div ref={wrapRef} style={{ position: "relative", display: "flex", alignItems: "center" }}>
      {user ? (
        <button
          onClick={() => setMenuOpen((o) => !o)}
          title={`Account: ${user.email}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          style={{
            padding: 2, background: menuOpen || hov ? "#C8C8C8" : "transparent",
            border: "none", borderRadius: "50%", cursor: "pointer", display: "flex",
          }}
          onMouseEnter={() => setHov(true)}
          onMouseLeave={() => setHov(false)}
        >
          <Avatar user={user} size={28} />
        </button>
      ) : (
        <button
          onClick={() => setModal("auth")}
          onMouseEnter={() => setHov(true)}
          onMouseLeave={() => setHov(false)}
          style={{
            padding: "5px 12px", background: hov ? "#006BB3" : "#007ACC", color: "#FFFFFF",
            border: "none", borderRadius: 6, fontSize: 13, fontFamily: "inherit",
            cursor: "pointer", whiteSpace: "nowrap",
          }}
        >
          Sign in
        </button>
      )}

      {menuOpen && user && (
        <div
          role="menu"
          style={{
            position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 300,
            minWidth: 220, maxWidth: 280, background: "#E7E8EC", border: "1px solid #EEEEF2",
            borderRadius: 8, padding: "4px 0", boxShadow: "0 6px 20px rgba(0,0,0,0.15)",
            textAlign: "left", lineHeight: 1.4,
          }}
        >
          <div style={{ padding: "8px 14px 10px", borderBottom: "1px solid #D6D7DB", marginBottom: 4 }}>
            {userDisplayName(user) !== user.email && (
              <div style={{ color: "#1E1E1E", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {userDisplayName(user)}
              </div>
            )}
            <div style={{ color: "#8A8A8A", fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {user.email}
            </div>
          </div>
          <MenuItem onClick={() => { setMenuOpen(false); setModal("settings"); }}>Account settings</MenuItem>
          <MenuItem onClick={() => { setMenuOpen(false); supabase.auth.signOut(); }}>Sign out</MenuItem>
        </div>
      )}

      {modal === "auth" && <AuthModal dirtyRef={dirtyRef} onClose={() => setModal(null)} />}
      {modal === "settings" && user && <AccountSettingsModal user={user} onClose={() => setModal(null)} />}
    </div>
  );
}
