// Receipts where the holder chooses which fields to reveal.
// Each field gets its own random salt and hash. The issuer signs all the hashes,
// so hidden fields stay hidden but cannot be swapped or removed unnoticed.
const text = new TextEncoder();
const algorithm = { name: "ECDSA", namedCurve: "P-256" };
const signing = { name: "ECDSA", hash: "SHA-256" };

const toBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));

const hashField = async (name, value, salt) =>
  toBase64(await crypto.subtle.digest("SHA-256", text.encode(JSON.stringify([name, value, salt]))));

const signedBytes = hashes =>
  text.encode(JSON.stringify(["pairway-receipt-v1", ...Object.entries(hashes).sort(([a], [b]) => (a < b ? -1 : 1))]));

export async function createIssuer() {
  const keys = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  return { keys, publicKey: toBase64(await crypto.subtle.exportKey("raw", keys.publicKey)) };
}

/** The full receipt. Keep it private: it contains every value. */
export async function issueReceipt(fields, issuer) {
  const revealed = {};
  const hashes = {};
  for (const [name, value] of Object.entries(fields)) {
    const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)));
    revealed[name] = { value: String(value), salt };
    hashes[name] = await hashField(name, String(value), salt);
  }
  const signature = toBase64(await crypto.subtle.sign(signing, issuer.keys.privateKey, signedBytes(hashes)));
  return { version: 1, hashes, revealed, signature };
}

/** A copy that reveals only the named fields. */
export function shareReceipt(receipt, names) {
  const revealed = {};
  for (const name of names) {
    if (!receipt.revealed[name]) throw new RangeError(`Unknown receipt field: ${name}`);
    revealed[name] = receipt.revealed[name];
  }
  return { ...receipt, revealed };
}

/**
 * Checks a shared receipt against an issuer key the reader already trusts.
 * Returns the revealed values and the names of the hidden fields.
 */
export async function verifyReceipt(receipt, trustedPublicKey) {
  try {
    const key = await crypto.subtle.importKey("raw", fromBase64(trustedPublicKey), algorithm, false, ["verify"]);
    const signed = await crypto.subtle.verify(
      signing, key, fromBase64(receipt.signature), signedBytes(receipt.hashes),
    );
    if (receipt.version !== 1 || !signed) return { valid: false };
    const values = {};
    for (const [name, { value, salt }] of Object.entries(receipt.revealed)) {
      if (!Object.hasOwn(receipt.hashes, name) || (await hashField(name, value, salt)) !== receipt.hashes[name]) {
        return { valid: false };
      }
      values[name] = value;
    }
    return { valid: true, values, hidden: Object.keys(receipt.hashes).filter(name => !Object.hasOwn(values, name)) };
  } catch {
    return { valid: false };
  }
}
