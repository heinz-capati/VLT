import { addDaysLocal, getLocalDateString } from './format.js';

/**
 * Compute dynamic QUICK REPEAT suggestions from real transaction history
 * using frequency + recency scoring over the last 60 days.
 *
 * Scoring:
 * - Entries in last 14 days: +3 pts each
 * - Entries 15–60 days ago: +1 pt each
 * - Tie-breaker: most recent tx_date, then created_at
 *
 * Returns at most the top 4 suggestions for the given mode ('out' | 'in').
 */
export function computeQuickRepeatSuggestions(
  transactions,
  mode,
  today = getLocalDateString()
) {
  if (mode !== 'out' && mode !== 'in') return [];
  if (!Array.isArray(transactions) || transactions.length === 0) return [];

  const cutoff60 = addDaysLocal(today, -60);
  const cutoff14 = addDaysLocal(today, -14);
  const groups = new Map();

  for (const tx of transactions) {
    if (!tx || tx.type !== mode) continue;
    if (mode === 'out' && tx.is_event) continue;

    const displayMerchant = String(tx.merchant || '').trim();
    if (!displayMerchant) continue;

    const txDate = String(tx.tx_date || '').slice(0, 10);
    if (!txDate || txDate < cutoff60) continue;

    const createdAt = String(tx.created_at || '');
    const key = displayMerchant.toLowerCase();
    const pts = txDate >= cutoff14 ? 3 : 1;
    const accountId = mode === 'out' ? tx.from_account_id ?? null : tx.to_account_id ?? null;

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        score: pts,
        latestDate: txDate,
        latestCreatedAt: createdAt,
        merchant: displayMerchant,
        amount: Number(tx.amount ?? 0) || 0,
        currency: String(tx.currency || 'PHP').trim().toUpperCase(),
        account_id: accountId,
        category: tx.category || null,
      });
    } else {
      const entry = groups.get(key);
      entry.score += pts;
      if (
        txDate > entry.latestDate ||
        (txDate === entry.latestDate && createdAt > entry.latestCreatedAt)
      ) {
        entry.latestDate = txDate;
        entry.latestCreatedAt = createdAt;
        entry.merchant = displayMerchant;
        entry.amount = Number(tx.amount ?? 0) || 0;
        entry.currency = String(tx.currency || 'PHP').trim().toUpperCase();
        entry.account_id = accountId;
        entry.category = tx.category || null;
      }
    }
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const dateDiff = b.latestDate.localeCompare(a.latestDate);
      if (dateDiff !== 0) return dateDiff;
      return b.latestCreatedAt.localeCompare(a.latestCreatedAt);
    })
    .slice(0, 4);
}
