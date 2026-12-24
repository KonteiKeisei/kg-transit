// Fares in the sheets' coins. Pure apart from reading whether KG Cities runs.
// With KG Cities the coins are US money (pp a dollar, gp a quarter, ep a dime, sp a nickel, cp a
// penny), counted in thousandths of a dollar and shown in dollars. The city packs' fares are written
// in these coins. Without it they are D&D's coins, counted in copper and shown as coins. This code
// calls both amounts copper, and a pp is 1000 either way.

const coinTable = (values) => Object.entries(values).map(([key, value]) => ({ key, value, label: key }));
const DND = coinTable({ pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 });
const US = coinTable({ pp: 1000, gp: 250, ep: 100, sp: 50, cp: 10 });
const DOLLAR = 1000;

/** The coins and what each is worth in this world, largest first. */
export const coins = () => (showsDollars() ? US : DND);

/** A fare setting ({ amount, coin }) in copper. */
export function fareValue(fare) {
  const table = coins();
  const coin = table.find((c) => c.key === fare?.coin) ?? table.find((c) => c.key === "sp");
  return Math.max(0, Math.round((Number(fare?.amount) || 0) * coin.value));
}

/** Dollars, to the cent, in copper. */
export const dollarsToCopper = (dollars) => Math.round(dollars * 100) * DOLLAR / 100;

export function walletValue(currency = {}) {
  return coins().reduce((sum, coin) => sum + Math.max(0, Math.floor(Number(currency[coin.key]) || 0)) * coin.value, 0);
}

/**
 * Prices are shown in dollars only with KG Cities (its US city scenes, 1980s or today). Otherwise
 * (KG Realms, or KG Transit on its own) in the coins themselves (4.10.2).
 */
export const showsDollars = () => !!globalThis.game?.modules?.get?.("kg-cities")?.active;

/** An amount in coins, largest first, as KG Realms writes it: "71 pp 4 gp 2 sp". */
export function coinText(copper) {
  let left = Math.max(0, Math.round(copper));
  if (!left) return "0 cp";
  const parts = [];
  for (const coin of DND) {
    if (coin.key === "ep") continue;
    const n = Math.floor(left / coin.value);
    if (n) parts.push(`${n.toLocaleString("en-US")} ${coin.label}`);
    left -= n * coin.value;
  }
  return parts.join(" ");
}

/**
 * An amount in copper as dollars ("$4.98", with KG Cities) or coins ("4 pp 9 gp 8 sp"). `free`
 * (a fare of nothing) says "free" instead of nothing.
 */
export function formatMoney(copper, { free = false, dollars = showsDollars() } = {}) {
  if (!copper && free) return "free";
  if (!dollars) return coinText(copper);
  const amount = Math.max(0, copper) / DOLLAR;
  return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Fewest coins making `copper` exactly (these denominations are canonical, so greedy is optimal). */
export function makeChange(copper) {
  const change = {};
  let left = copper;
  for (const coin of coins()) {
    change[coin.key] = Math.floor(left / coin.value);
    left -= change[coin.key] * coin.value;
  }
  return change;
}

/**
 * Pay `price` (copper) from a wallet. Pays exactly if the coins allow it, otherwise overpays
 * by as little as possible and takes change. Among equal amounts, uses the fewest coins.
 * Returns { paid, change, after } as coin counts, or null when the wallet is short.
 */
export function pay(currency, price) {
  const table = coins(), least = table.at(-1).value;
  price = Math.round(price / least) * least; // The smallest coin is as exact as a wallet gets.
  const have = Object.fromEntries(table.map((c) => [c.key, Math.max(0, Math.floor(Number(currency?.[c.key]) || 0))]));
  if (price <= 0) return { paid: makeChange(0), change: makeChange(0), after: have };
  if (walletValue(have) < price) return null;

  // Bounded knapsack over amounts up to price + (largest coin - 1): overpaying by a whole
  // largest coin or more is never needed.
  const limit = price + table[0].value - 1;
  let best = new Array(limit + 1).fill(null);
  best[0] = { count: 0, used: makeChange(0) };
  for (const coin of table) {
    const next = best.slice();
    const most = Math.min(have[coin.key], Math.ceil(limit / coin.value));
    for (let amount = 0; amount <= limit; amount++) {
      if (!best[amount]) continue;
      for (let n = 1; n <= most; n++) {
        const total = amount + n * coin.value;
        if (total > limit) break;
        const count = best[amount].count + n;
        if (!next[total] || count < next[total].count) next[total] = { count, used: { ...best[amount].used, [coin.key]: n } };
      }
    }
    best = next;
  }
  // Adding coins smallest first until the price is met overshoots by less than the largest
  // coin, so some amount in [price, limit] is always reachable.
  let amount = price;
  while (!best[amount]) amount++;
  const paid = best[amount].used;
  const change = makeChange(amount - price);
  const after = Object.fromEntries(table.map((c) => [c.key, have[c.key] - paid[c.key] + change[c.key]]));
  return { paid, change, after };
}
