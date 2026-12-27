import { getLocalDateString } from './format';

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildBackupPayload({
  accounts,
  snapshots,
  transactions,
  budgets,
  recurringRules,
}) {
  const vaultHoldings = accounts
    .filter((a) => Array.isArray(a.vault_holdings))
    .map((a) => ({
      account_id: a.id,
      account_name: a.name,
      holdings: a.vault_holdings,
    }));

  return {
    app: 'VLT',
    version: '1.0',
    exported_at: new Date().toISOString(),
    accounts,
    vault_holdings: vaultHoldings,
    transactions,
    budgets,
    recurring_rules: recurringRules,
    net_worth_snapshots: snapshots,
  };
}

export function downloadJsonBackup(state) {
  const payload = buildBackupPayload(state);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const dateStr = getLocalDateString();
  triggerDownload(blob, `vlt-backup-${dateStr}.json`);
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadLedgerCsv(transactions, accounts) {
  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const headers = [
    'Date',
    'Type',
    'Amount',
    'Account',
    'To Account',
    'Fee',
    'Category',
    'Kind',
    'Description',
  ];

  const rows = transactions.map((tx) => {
    const fromAcc = accountsById.get(tx.from_account_id);
    const toAcc = accountsById.get(tx.to_account_id);
    const primaryAcc = tx.type === 'in' ? toAcc : fromAcc;
    const destAcc = tx.type === 'move' ? toAcc : null;
    const signedAmount =
      tx.type === 'out'
        ? -Math.abs(tx.amount)
        : tx.type === 'sync'
          ? tx.adjustment
          : tx.amount;
    const kind = tx.type === 'out' ? (tx.is_event ? 'Event' : 'Regular') : tx.type.toUpperCase();

    return [
      tx.tx_date,
      tx.type.toUpperCase(),
      signedAmount.toFixed(2),
      primaryAcc?.name ?? '',
      destAcc?.name ?? '',
      tx.fee ? Number(tx.fee).toFixed(2) : '',
      tx.category ?? '',
      kind,
      tx.merchant ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const dateStr = getLocalDateString();
  triggerDownload(blob, `vlt-ledger-${dateStr}.csv`);
}

export function parseBackupJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Choose a VLT backup file.');
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.accounts)) {
    throw new Error('Missing accounts array. Choose a valid VLT backup.');
  }

  return {
    accounts: parsed.accounts,
    vault_holdings: Array.isArray(parsed.vault_holdings) ? parsed.vault_holdings : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    recurring_rules: Array.isArray(parsed.recurring_rules) ? parsed.recurring_rules : [],
    net_worth_snapshots: Array.isArray(parsed.net_worth_snapshots)
      ? parsed.net_worth_snapshots
      : [],
  };
}
