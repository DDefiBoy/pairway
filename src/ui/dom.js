import { format } from "../money.js";
import { countries } from "../sample-data.js";
import { say } from "./words.js";

export const $ = id => document.getElementById(id);

/** Builds an element. Text is always added as text, never as HTML. */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
  return node;
}

export const countryName = code => say(countries[code].name);
export const codeOf = code => countries[code].currency.code;
export const symbolOf = code => countries[code].currency.symbol;
export const currencyName = code => say(countries[code].currency.name);
/** An amount as people write it: no ".00" on whole numbers. */
export const amountIn = (minor, code) => format(minor, countries[code].currency.decimals).replace(/\.00$/, "");
export const money = (minor, code) => `${symbolOf(code)}${amountIn(minor, code)}`;

export function duration(minutes) {
  if (minutes < 60) return say("{n} minutes", { n: minutes });
  if (minutes < 1_440) return minutes === 60 ? say("1 hour") : say("{n} hours", { n: minutes / 60 });
  return minutes === 1_440 ? say("1 day") : say("{n} days", { n: minutes / 1_440 });
}

/** A share of a whole as a number from 0 to 100, for drawing only. */
export const percent = (part, whole) => (whole ? Number((part * 10_000n) / whole) / 100 : 0);
