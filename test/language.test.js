import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { routes, countries } from "../src/sample-data.js";
import { chooseLanguage, countryHere, languages } from "../src/ui/language.js";
import { say, sayError, useWords } from "../src/ui/words.js";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const load = code => JSON.parse(read(`src/languages/${code}.json`));
const codes = Object.keys(languages).filter(code => code !== "en");

test("location decides, unless someone chose a language", () => {
  const pick = options => chooseLanguage(options).code;
  assert.equal(pick({ timeZone: "Asia/Shanghai", browser: ["en-US"] }), "zh-Hans");
  assert.equal(pick({ timeZone: "Asia/Hong_Kong" }), "zh-Hant");
  assert.equal(pick({ timeZone: "Asia/Calcutta" }), "hi");
  assert.equal(pick({ timeZone: "Asia/Karachi" }), "ur");
  assert.equal(pick({ timeZone: "Asia/Saigon" }), "vi");
  assert.equal(pick({ timeZone: "Africa/Nairobi" }), "sw");
  assert.equal(pick({ timeZone: "Africa/Lagos", browser: ["fr"] }), "en");
  assert.equal(pick({ timeZone: "Asia/Shanghai", chosen: [null, "vi"] }), "vi");
  assert.equal(pick({ timeZone: "Asia/Shanghai", chosen: ["toString"] }), "zh-Hans");
  assert.equal(pick({ timeZone: "Europe/Paris", browser: ["fr", "zh-TW"] }), "zh-Hant");
  assert.equal(pick({ timeZone: "Europe/Paris", browser: ["fr"] }), "en");
});

test("the starting country comes from the time zone", () => {
  assert.equal(countryHere("Africa/Lagos"), "NG");
  assert.equal(countryHere("Asia/Shanghai"), "CN");
  assert.equal(countryHere("Africa/Dar_es_Salaam"), undefined);
});

test("every text in the app exists in every language", () => {
  const needed = new Set([...Object.values(countries), ...routes, ...Object.values(countries).map(c => c.currency)].map(item => item.name));
  for (const file of readdirSync(new URL("src/ui/", root))) {
    for (const [, text] of read(`src/ui/${file}`).matchAll(/\bsay\(\s*"((?:[^"\\]|\\.)*)"/g)) needed.add(text);
  }
  const page = read("index.html").replace(/^[\s\S]*?<body>/, "").replace(/<script[\s\S]*?<\/script>/g, "");
  for (const [, text] of page.matchAll(/>([^<>]+)</g)) if (text.trim()) needed.add(text.trim());
  for (const [, text] of page.matchAll(/aria-label="([^"]+)"/g)) needed.add(text);
  for (const text of ["Processing", "Refunded", "Paid", "Status", "Date", "Recipient", "Invoice", "Sent", "Recipient gets", "Total cost", "Route", "Note",
    "Not given", "Simulated payment. No real money moved."]) needed.add(text);
  for (const text of ["US dollars", "euros"]) needed.add(text);
  needed.delete("Pairway");
  needed.delete("English");
  needed.delete("0000 0000 00");
  needed.delete("Rates By Exchange Rate API"); // the provider requires these exact words
  for (const code of codes) {
    const words = load(code);
    assert.deepEqual([...needed].filter(text => !words[text]), [], code);
  }
});

test("every language has the same texts and the same blanks to fill", () => {
  const blanks = text => (text.match(/\{\w+\}/g) ?? []).sort();
  const first = Object.keys(load(codes[0]));
  for (const code of codes) {
    const words = load(code);
    assert.deepEqual(Object.keys(words), first, code);
    for (const [english, text] of Object.entries(words)) assert.deepEqual(blanks(text), blanks(english), `${code}: ${english}`);
  }
});

test("errors are translated, values included", () => {
  useWords(load("vi"));
  assert.equal(sayError(new Error("India allows up to ₹2,500,000.00 per payment.")), "Ấn Độ cho phép tối đa ₹2,500,000.00 mỗi khoản thanh toán.");
  assert.equal(sayError(new Error("Something new")), "Something new");
  assert.equal(say("Something {a}", { a: "$&" }), "Something $&");
  useWords({});
});
