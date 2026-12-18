/** Derives a daily irreversible HMAC digest for shared-network rate limiting. */
function networkPrefix(address: string): string | null {
  if (!address || address !== address.trim() || /[,\s%]/u.test(address)) return null;
  if (/^\d+(?:\.\d+){3}$/u.test(address)) {
    const octets = address.split(".");
    if (octets.some((part) => !/^(?:0|[1-9]\d{0,2})$/u.test(part) || Number(part) > 255)) return null;
    return `v4:${octets.join(".")}`;
  }
  if (!address.includes(":")) return null;
  try {
    const host = new URL(`http://[${address}]/`).hostname.slice(1, -1);
    const halves = host.split("::");
    if (halves.length > 2) return null;
    const left = halves[0] ? halves[0].split(":") : [];
    const right = halves[1] ? halves[1].split(":") : [];
    const missing = 8 - left.length - right.length;
    if (missing < 0 || (halves.length === 2 && missing < 1) || (halves.length === 1 && missing !== 0)) return null;
    const groups = [...left, ...Array(missing).fill("0"), ...right];
    if (groups.length !== 8 || groups.some((part) => !/^[0-9a-f]{1,4}$/iu.test(part))) return null;
    // Map IPv4-mapped IPv6 addresses to full IPv4 rather than collapsing them under /64.
    if (groups.slice(0, 5).every((part) => Number.parseInt(part, 16) === 0) &&
        Number.parseInt(groups[5], 16) === 0xffff) {
      const high = Number.parseInt(groups[6], 16);
      const low = Number.parseInt(groups[7], 16);
      return `v4:${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
    }
    return `v6:${groups.slice(0, 4).map((part) => Number.parseInt(part, 16).toString(16)).join(":")}::/64`;
  } catch { return null; }
}

export async function networkHash(address: string | null, day: string, pepper: string): Promise<string | null> {
  const prefix = networkPrefix(address ?? "");
  if (!prefix) return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`${day}:${prefix}`)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
