let words = {};
export const useWords = next => { words = next; };

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? values[name] : whole));

/** Shows a text in the chosen language. Anything without a translation stays in English. */
export const say = (text, values = {}) => fill(Object.hasOwn(words, text) ? words[text] : text, values);

// Errors arrive as finished sentences, so these are matched to find the values inside.
const patterns = ["Use at most {n} decimal places.", "{country} allows up to {amount} per payment."];

export function sayError({ shortMessage, message }) {
  const text = shortMessage ?? message;
  for (const pattern of patterns) {
    const match = new RegExp(`^${pattern.replaceAll(".", "\\.").replace(/\{(\w+)\}/g, "(?<$1>.+)")}$`).exec(text);
    if (match) return say(pattern, Object.fromEntries(Object.entries(match.groups).map(([k, v]) => [k, say(v)])));
  }
  return say(text);
}
