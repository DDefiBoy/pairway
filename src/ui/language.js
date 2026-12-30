// Picks a language from the device's time zone, then shows every text in it.
// The time zone gives a good idea of the country without asking permission,
// tracking anyone or sending anything to another service.
import { say, useWords } from "./words.js";

export const languages = {
  en: "English", "zh-Hans": "简体中文", "zh-Hant": "繁體中文", hi: "हिन्दी", ur: "اردو", vi: "Tiếng Việt", sw: "Kiswahili",
};

const byTimeZone = {
  "Asia/Shanghai": "zh-Hans", "Asia/Chongqing": "zh-Hans", "Asia/Chungking": "zh-Hans", "Asia/Harbin": "zh-Hans",
  "Asia/Urumqi": "zh-Hans", "Asia/Kashgar": "zh-Hans", PRC: "zh-Hans",
  "Asia/Hong_Kong": "zh-Hant", Hongkong: "zh-Hant", "Asia/Macau": "zh-Hant", "Asia/Macao": "zh-Hant", "Asia/Taipei": "zh-Hant",
  "Asia/Kolkata": "hi", "Asia/Calcutta": "hi", "Asia/Karachi": "ur",
  "Asia/Ho_Chi_Minh": "vi", "Asia/Saigon": "vi",
  "Africa/Nairobi": "sw", "Africa/Dar_es_Salaam": "sw",
  "Africa/Lagos": "en", "Africa/Accra": "en",
};

const countryByTimeZone = {
  "Africa/Lagos": "NG", "Africa/Accra": "GH", "Africa/Nairobi": "KE", "Asia/Hong_Kong": "HK", Hongkong: "HK",
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Karachi": "PK", "Asia/Ho_Chi_Minh": "VN", "Asia/Saigon": "VN",
};
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The visitor's country, if Pairway serves it. */
export const countryHere = (timeZone = zone()) =>
  (byTimeZone[timeZone] === "zh-Hans" ? "CN" : countryByTimeZone[timeZone]);

function fromBrowser(tag) {
  const lower = String(tag).toLowerCase();
  if (/^zh\b/.test(lower)) return /hant|-tw|-hk|-mo/.test(lower) ? "zh-Hant" : "zh-Hans";
  return Object.keys(languages).find(code => code === lower.split("-")[0]);
}

/** A choice made by hand always wins, then location, then the browser's own language, then English. */
export function chooseLanguage({ chosen = [], timeZone, browser = [] }) {
  const picked = chosen.find(code => Object.hasOwn(languages, code));
  if (picked) return { code: picked, reason: "chosen" };
  if (Object.hasOwn(byTimeZone, timeZone)) return { code: byTimeZone[timeZone], reason: "location" };
  return { code: browser.map(fromBrowser).find(Boolean) ?? "en", reason: "browser" };
}

const KEY = "pairway-language";
const files = {
  "zh-Hans": () => import("../languages/zh-Hans.json"),
  "zh-Hant": () => import("../languages/zh-Hant.json"),
  hi: () => import("../languages/hi.json"),
  ur: () => import("../languages/ur.json"),
  vi: () => import("../languages/vi.json"),
  sw: () => import("../languages/sw.json"),
};

function saved() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

function change(code) {
  try { localStorage.setItem(KEY, code); } catch { /* storage is blocked: the address below still carries the choice */ }
  const url = new URL(location.href);
  url.searchParams.set("lang", code);
  location.assign(url);
}

/** Translates the words already on the page. Everything else is translated as it is drawn. */
function translatePage() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.data.trim();
    if (text) node.data = node.data.replace(text, () => say(text));
  }
  for (const node of document.querySelectorAll("[aria-label]")) node.setAttribute("aria-label", say(node.getAttribute("aria-label")));
}

export async function startLanguage() {
  let { code, reason } = chooseLanguage({
    chosen: [new URLSearchParams(location.search).get("lang"), saved()],
    timeZone: zone(),
    browser: navigator.languages,
  });
  if (code !== "en") {
    try {
      useWords((await files[code]()).default);
    } catch { code = "en"; }
  }
  document.documentElement.lang = code;
  document.documentElement.dir = code === "ur" ? "rtl" : "ltr";
  translatePage();

  const picker = document.getElementById("language");
  picker.replaceChildren(...Object.entries(languages).map(([value, name]) => Object.assign(new Option(name, value), { lang: value })));
  picker.value = code;
  picker.addEventListener("change", () => change(picker.value));
  if (reason === "location" && code !== "en") {
    document.getElementById("language-note").hidden = false;
    document.getElementById("use-english").addEventListener("click", () => change("en"));
  }
}
