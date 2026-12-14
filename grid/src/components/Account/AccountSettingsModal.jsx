// Account settings popup: who's signed in, sign-in methods, passkeys,
// sign out and delete account.

import { useCallback, useEffect, useState } from "react";
import { supabase, PASSKEYS_SUPPORTED, friendlyAuthError } from "../../auth/supabaseClient";
import { userDisplayName, hasGoogleIdentity } from "../../auth/useAuth";
import { Modal, Title, Button, TextInput, ErrorText, InfoText, SectionLabel, KeyIcon, COLORS } from "./ui";
import Avatar from "./Avatar";

const fmtDate = (iso) => {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return "";
  }
};

function Row({ left, right }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
      padding: "8px 10px", background: COLORS.white, border: "1px solid #D6D7DB", borderRadius: 6,
    }}>
      <div style={{ minWidth: 0, flex: 1 }}>{left}</div>
      {right && <div style={{ flexShrink: 0 }}>{right}</div>}
    </div>
  );
}

const Muted = ({ children }) => <div style={{ color: COLORS.textDim, fontSize: 11, marginTop: 2 }}>{children}</div>;
const Strong = ({ children }) => (
  <div style={{ color: COLORS.text, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{children}</div>
);

export default function AccountSettingsModal({ user, onClose }) {
  const [passkeys, setPasskeys] = useState(null); // null = loading
  const [busy, setBusy] = useState(null); // null | "add" | "remove:<id>" | "signout" | "delete"
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(null); // passkey id
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");

  const loadPasskeys = useCallback(async () => {
    const { data, error: err } = await supabase.auth.passkey.list();
    if (err) {
      setPasskeys([]);
      // Passkeys switched off in the dashboard → just show none.
      if (err.code !== "passkey_disabled") setError(friendlyAuthError(err));
      return;
    }
    setPasskeys(data || []);
  }, []);

  useEffect(() => {
    if (PASSKEYS_SUPPORTED) loadPasskeys();
    else setPasskeys([]);
  }, [loadPasskeys]);

  const run = async (kind, fn) => {
    setError("");
    setInfo("");
    setBusy(kind);
    try {
      await fn();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const addPasskey = () =>
    run("add", async () => {
      const { error: err } = await supabase.auth.registerPasskey();
      if (err) throw err;
      await loadPasskeys();
      setInfo("Passkey added. Next time, choose \"Sign in with a passkey\".");
    });

  const removePasskey = (id) =>
    run(`remove:${id}`, async () => {
      const { error: err } = await supabase.auth.passkey.delete({ passkeyId: id });
      if (err) throw err;
      setConfirmRemove(null);
      await loadPasskeys();
    });

  const signOut = () =>
    run("signout", async () => {
      const { error: err } = await supabase.auth.signOut();
      if (err) throw err;
      onClose();
    });

  const deleteAccount = () =>
    run("delete", async () => {
      // Server function (supabase/functions/delete-account) — deleting a
      // user needs the secret key, which never ships in the app.
      const { error: err } = await supabase.functions.invoke("delete-account", { method: "POST" });
      if (err) throw new Error("Couldn't delete the account. Please try again or use Help → Report Issue.");
      await supabase.auth.signOut({ scope: "local" });
      onClose();
    });

  const google = hasGoogleIdentity(user);
  const name = userDisplayName(user);
  const locked = busy === "delete" || busy === "add";

  return (
    <Modal onClose={onClose} locked={locked} width={440} label="Account settings">
      <Title>Account settings</Title>

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 22 }}>
        <Avatar user={user} size={40} />
        <div style={{ minWidth: 0 }}>
          {name !== user.email && <Strong>{name}</Strong>}
          <div style={{ color: COLORS.textMid, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</div>
          {user.created_at && <Muted>Member since {fmtDate(user.created_at)}</Muted>}
        </div>
      </div>

      <div style={{ marginBottom: 22 }}>
        <SectionLabel>Sign-in methods</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <Row
            left={<><Strong>Email code</Strong><Muted>A one-time code sent to {user.email}</Muted></>}
            right={<span style={{ color: "#2E7D32", fontSize: 12 }}>On</span>}
          />
          <Row
            left={
              <>
                <Strong>Google</Strong>
                <Muted>{google ? "Connected" : "Sign in with Google using this email to connect it"}</Muted>
              </>
            }
            right={google ? <span style={{ color: "#2E7D32", fontSize: 12 }}>Connected</span> : null}
          />
        </div>
      </div>

      <div style={{ marginBottom: 22 }}>
        <SectionLabel>Passkeys</SectionLabel>
        {!PASSKEYS_SUPPORTED ? (
          <InfoText>This browser doesn't support passkeys.</InfoText>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {passkeys === null && <InfoText>Loading…</InfoText>}
            {passkeys?.length === 0 && (
              <InfoText>
                Passkeys let you sign in with your fingerprint, face or device PIN — no code needed.
              </InfoText>
            )}
            {passkeys?.map((pk) => (
              <Row
                key={pk.id}
                left={
                  <>
                    <Strong>{pk.friendly_name || "Passkey"}</Strong>
                    <Muted>
                      Added {fmtDate(pk.created_at)}
                      {pk.last_used_at ? ` · Last used ${fmtDate(pk.last_used_at)}` : ""}
                    </Muted>
                  </>
                }
                right={
                  confirmRemove === pk.id ? (
                    <div style={{ display: "flex", gap: 10 }}>
                      <Button variant="link" onClick={() => setConfirmRemove(null)} disabled={!!busy}>Cancel</Button>
                      <Button
                        variant="link"
                        style={{ color: COLORS.danger }}
                        onClick={() => removePasskey(pk.id)}
                        busy={busy === `remove:${pk.id}`}
                      >
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <Button variant="link" onClick={() => setConfirmRemove(pk.id)} disabled={!!busy}>Remove</Button>
                  )
                }
              />
            ))}
            <Button onClick={addPasskey} busy={busy === "add"} disabled={!!busy && busy !== "add"} style={{ marginTop: 4 }}>
              <KeyIcon /> Add a passkey
            </Button>
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <ErrorText>{error}</ErrorText>
        <InfoText>{info}</InfoText>
        <Button onClick={signOut} busy={busy === "signout"} disabled={!!busy && busy !== "signout"}>
          Sign out
        </Button>
      </div>

      <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid #D6D7DB" }}>
        {!deleteOpen ? (
          <Button variant="link" style={{ color: COLORS.danger }} onClick={() => setDeleteOpen(true)} disabled={!!busy}>
            Delete account…
          </Button>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ color: COLORS.danger, fontSize: 12, lineHeight: 1.5 }}>
              This permanently deletes your StitchGrid account and sign-in methods. Charts saved on your
              computer are not affected. Type <strong>DELETE</strong> to confirm.
            </div>
            <TextInput value={deleteText} onChange={(e) => setDeleteText(e.target.value)} placeholder="DELETE" disabled={busy === "delete"} />
            <div style={{ display: "flex", gap: 8 }}>
              <Button onClick={() => { setDeleteOpen(false); setDeleteText(""); }} disabled={busy === "delete"}>Cancel</Button>
              <Button variant="danger" onClick={deleteAccount} busy={busy === "delete"} disabled={deleteText !== "DELETE"}>
                Delete account
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
