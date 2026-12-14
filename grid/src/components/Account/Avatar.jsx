import { useState } from "react";
import { userAvatarUrl, userInitial } from "../../auth/useAuth";

// Round account picture: the Google photo when there is one, otherwise the
// first letter of the email on a coloured circle.
export default function Avatar({ user, size = 28 }) {
  const [imgFailed, setImgFailed] = useState(false);
  const url = userAvatarUrl(user);
  const common = {
    width: size, height: size, borderRadius: "50%", flexShrink: 0,
    boxSizing: "border-box", display: "block",
  };
  if (url && !imgFailed) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        style={{ ...common, objectFit: "cover", border: "1px solid #C8C8C8" }}
      />
    );
  }
  return (
    <span style={{
      ...common, display: "flex", alignItems: "center", justifyContent: "center",
      background: "#007ACC", color: "#FFFFFF", fontSize: Math.round(size * 0.46),
      fontFamily: "Arial, sans-serif", lineHeight: 1, userSelect: "none",
    }}>
      {userInitial(user)}
    </span>
  );
}
