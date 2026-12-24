import { test } from "node:test";
import assert from "node:assert/strict";
import { dollarsToCopper, fareValue, formatMoney, makeChange, pay, walletValue } from "../scripts/fare.mjs";
const formatDollars = formatMoney;

const wallet = (pp = 0, gp = 0, ep = 0, sp = 0, cp = 0) => ({ pp, gp, ep, sp, cp });

test("fare settings in copper", () => {
  assert.equal(fareValue({ amount: 2, coin: "sp" }), 20);
  assert.equal(fareValue({ amount: 1, coin: "gp" }), 100);
  assert.equal(fareValue({ amount: 0, coin: "gp" }), 0);
  assert.equal(fareValue(undefined), 0);
});

test("money text: coins without KG Cities, dollars with it", () => {
  const modules = (cities) => ({ modules: { get: (id) => (id === "kg-cities" && cities ? { active: true } : null) }, settings: { get: () => 1000 } });
  const before = globalThis.game;
  try {
    // KG Realms, or KG Transit alone (4.10.2): the coins, largest first, as KG Realms writes them.
    globalThis.game = modules(false);
    assert.equal(formatMoney(20), "2 sp");
    assert.equal(formatMoney(71420), "71 pp 4 gp 2 sp");
    assert.equal(formatMoney(150), "1 gp 5 sp");
    assert.equal(formatMoney(0), "0 cp");
    assert.equal(formatMoney(0, { free: true }), "free");
    // KG Cities: the period's dollars, as before.
    globalThis.game = modules(true);
    assert.equal(formatMoney(20), "$0.02");
    assert.equal(formatMoney(71420), "$71.42");
  } finally {
    globalThis.game = before;
  }
});

test("wallet value and money text", () => {
  assert.equal(walletValue(wallet(1, 2, 1, 3, 4)), 1000 + 200 + 50 + 30 + 4);
  // With KG Cities: dollars ($1 is a platinum piece).
  const formatMoney = (c, o = {}) => formatDollars(c, { dollars: true, ...o });
  assert.equal(formatMoney(4980), "$4.98");
  assert.equal(formatMoney(150), "$0.15");
  assert.equal(formatMoney(1946900), "$1,946.90");
  assert.equal(formatMoney(0), "$0.00");
  assert.equal(formatMoney(0, { free: true }), "free");
});

test("exact coins pay exactly", () => {
  const r = pay(wallet(0, 0, 0, 5, 0), 20);
  assert.deepEqual(r.paid, wallet(0, 0, 0, 2, 0));
  assert.deepEqual(r.after, wallet(0, 0, 0, 3, 0));
});

test("a gold piece gets change back", () => {
  const r = pay(wallet(0, 1), 20);
  assert.deepEqual(r.paid, wallet(0, 1));
  assert.deepEqual(r.change, wallet(0, 0, 1, 3, 0));
  assert.equal(walletValue(r.after), 80);
});

test("short of the fare", () => {
  assert.equal(pay(wallet(0, 0, 0, 1, 5), 20), null);
});

test("value is conserved", () => {
  for (const w of [wallet(1, 1, 1, 1, 1), wallet(0, 0, 3, 0, 0), wallet(0, 0, 0, 0, 40), wallet(2)]) {
    const r = pay(w, 35);
    assert.equal(walletValue(r.after), walletValue(w) - 35);
    for (const v of Object.values(r.after)) assert.ok(v >= 0);
  }
});

test("with KG Cities, coins are US money", () => {
  const before = globalThis.game;
  globalThis.game = { modules: { get: (id) => (id === "kg-cities" ? { active: true } : null) } };
  try {
    assert.equal(walletValue(wallet(1, 1, 1, 1, 1)), 1410);
    assert.equal(formatMoney(fareValue({ amount: 3, coin: "gp" })), "$0.75"); // Boston, 1986.
    assert.equal(formatMoney(fareValue({ amount: 9, coin: "ep" })), "$0.90"); // Chicago, 1986.
    const r = pay(wallet(1), fareValue({ amount: 3, coin: "gp" }));
    assert.deepEqual(r.change, wallet(0, 1));
    assert.equal(pay(wallet(0, 2), fareValue({ amount: 3, coin: "gp" })), null);
    assert.deepEqual(makeChange(410), wallet(0, 1, 1, 1, 1));
    assert.equal(formatMoney(walletValue(pay(wallet(400), dollarsToCopper(321.456)).after)), "$78.54");
  } finally {
    globalThis.game = before;
  }
});

test("change is the fewest coins", () => {
  assert.deepEqual(makeChange(1166), wallet(1, 1, 1, 1, 6));
});
