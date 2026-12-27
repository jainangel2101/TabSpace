import { useState } from "react";

/** The site's icon, or its first letter when there isn't one to show. */
export function Favicon({ src, domain }: { src?: string; domain: string }) {
  const [failed, setFailed] = useState<string>();
  if (src && failed !== src) {
    return <img className="favicon" src={src} alt="" onError={() => setFailed(src)} />;
  }
  return <span className="favicon letter" aria-hidden="true">{(domain[0] ?? "?").toUpperCase()}</span>;
}
