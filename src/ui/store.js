import { Pairway, deserialize, serialize } from "../core.js";
import { config, openingOrders } from "../sample-data.js";

const KEY = "pairway-demo";
const listeners = [];

function start() {
  const demo = new Pairway(config);
  openingOrders.forEach(({ from, to, sendMinor, ...details }, i) =>
    demo.send({ quoteId: demo.quote({ from, to, sendMinor }).id, requestId: `opening-${i}`, ...details }));
  return demo;
}

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return new Pairway(config, { state: deserialize(saved) });
  } catch { /* missing, blocked or damaged: start again */ }
  return start();
}

export const store = {
  app: load(),
  version: 0,
  onChange(listener) { listeners.push(listener); },
  /** Runs a change, saves it and redraws every screen. */
  update(change) {
    const result = change(this.app);
    this.version++;
    try {
      localStorage.setItem(KEY, serialize(this.app));
    } catch { /* storage is blocked: the demo still works until reload */ }
    listeners.forEach(listener => listener());
    return result;
  },
  reset() { this.update(() => { this.app = start(); }); },
};
