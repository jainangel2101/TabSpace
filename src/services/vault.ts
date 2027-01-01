/** Password-protected backups and the PIN that covers a space. */
const bytes = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
function base64(data: Uint8Array): string {
  let text = "";
  for (let at = 0; at < data.length; at += 0x8000) text += String.fromCharCode(...data.subarray(at, at + 0x8000));
  return btoa(text);
}
const ROUNDS = 600_000;
const secret = (password: string) => crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey", "deriveBits"]);
const keyFor = async (password: string, salt: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, await secret(password), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

export async function encryptBackup(text: string, password: string): Promise<string> {
  if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFor(password, salt), new TextEncoder().encode(text));
  return JSON.stringify({ format: "tabspace-encrypted", version: 1, salt: base64(salt), iv: base64(iv), data: base64(new Uint8Array(data)) });
}

export const isEncrypted = (source: string) => /^\s*\{\s*"format"\s*:\s*"tabspace-encrypted"/.test(source);

export async function decryptBackup(source: string, password: string): Promise<string> {
  try {
    const { salt, iv, data } = JSON.parse(source) as Record<"salt" | "iv" | "data", string>;
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, await keyFor(password, bytes(salt)), bytes(data)));
  } catch {
    throw new Error("That password doesn't open this file, or the file is damaged.");
  }
}

async function pinHash(pin: string, salt: string): Promise<string> {
  return base64(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: ROUNDS }, await secret(pin), 256)));
}
export async function makeLock(pin: string): Promise<{ salt: string; hash: string }> {
  if (pin.length < 4) throw new Error("Use at least 4 characters.");
  const salt = base64(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await pinHash(pin, salt) };
}
export const opensLock = async (pin: string, lock: { salt: string; hash: string }) => (await pinHash(pin, lock.salt)) === lock.hash;
