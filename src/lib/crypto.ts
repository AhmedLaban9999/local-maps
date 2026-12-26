// Decrypts maps written by scripts/encrypt_data.py. Keep the constants in step with it:
//   b"DMT1" | salt (16) | iv (12) | AES-256-GCM(gzip(json)) + 16-byte tag
//   key = PBKDF2-HMAC-SHA256(password, salt, 600 000 iterations)

const MAGIC = "DMT1";
const ITERATIONS = 600_000;

export class WrongPasswordError extends Error {}

export async function decryptDataset<T>(buf: ArrayBuffer, password: string): Promise<T> {
  const bytes = new Uint8Array(buf);
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== MAGIC) throw new Error("bad file format");
  const salt = bytes.subarray(4, 20);
  const iv = bytes.subarray(20, 32);
  const body = bytes.subarray(32);

  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"],
  );

  let zipped: ArrayBuffer;
  try {
    zipped = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, body);
  } catch {
    // GCM authentication fails for any wrong password.
    throw new WrongPasswordError();
  }
  const text = await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(text) as T;
}

// One password for all maps. Kept for this browser session, or on this device if asked.
const KEY = "domty-maps-pw";

export function storedPassword(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function storePassword(pw: string, remember: boolean) {
  try {
    sessionStorage.setItem(KEY, pw);
    if (remember) localStorage.setItem(KEY, pw);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the user just types it again next time */
  }
}

export function forgetPassword() {
  try {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
