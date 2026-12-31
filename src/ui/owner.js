// Hides the behind-the-scenes pages from visitors. Whoever has the private link can open them.
// The code runs in the browser and is public, so this keeps the pages out of sight, not secure.
// Never put real partner or customer data behind it.
const KEY_HASH = "d09c7f2df600d3a04868416a1dd7c4fcca4b8fe99031ff635fb94e16eb047310";
const SAVED = "pairway-owner";
let owner = false;

export const isOwner = () => owner;

export async function matches(key) {
  if (!key) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("") === KEY_HASH;
}

/** Opens the pages if the address, or this browser, holds the key. Removes the key from the address bar. */
export async function checkOwner() {
  const [page, key] = location.hash.slice(1).split("=");
  let saved = null;
  try { saved = localStorage.getItem(SAVED); } catch { /* storage is blocked: the link still works */ }
  if (key) history.replaceState(null, "", `#${page}`);
  if (await matches(key)) {
    owner = true;
    try { localStorage.setItem(SAVED, key); } catch { /* works until the page is closed */ }
  } else owner = owner || await matches(saved);
  document.getElementById("owner-link").hidden = !owner;
}
