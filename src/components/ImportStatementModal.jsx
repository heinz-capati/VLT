import { useEffect, useState } from 'react';
import { ArrowLeft, Check, ClipboardPaste, X } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { useFinance } from '../context/FinanceContext';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { IN_SOURCES, OUT_CATEGORIES } from '../lib/seedData';
import { formatCurrency, formatShortCategory, getAccountModalBalance } from '../lib/format';
import { SAMPLE_STATEMENT_TEXT, parseStatementText } from '../lib/statementParser';

function StagingBody({ onClose }) {
  const { accounts, transactions, addTransactionsBatch } = useFinance();
  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState(null); // null = paste step, array = staging step
  const [parseError, setParseError] = useState('');
  const [committing, setCommitting] = useState(false);

  const selectedRows = rows ? rows.filter((r) => r.checked) : [];
  const dupCount = rows ? rows.filter((r) => r.isDuplicate).length : 0;

  function handleParse() {
    setParseError('');
    const parsed = parseStatementText(rawText, accounts, transactions);
    if (parsed.length === 0) {
      setParseError('No transactions detected. Try lines like: 2026-12-27 | Coffee | -150 | Wallet');
      return;
    }
    setRows(parsed);
  }

  function updateRow(id, patch) {
    setRows((curr) =>
      curr.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.type && patch.type !== row.type) {
          next.category = patch.type === 'in' ? IN_SOURCES[0] : OUT_CATEGORIES[0];
        }
        return next;
      })
    );
  }

  async function handleCommit() {
    if (selectedRows.length === 0 || committing) return;
    setCommitting(true);
    try {
      await addTransactionsBatch(
        selectedRows.map((r) => ({
          type: r.type,
          amount: Math.abs(Number(r.amount) || 0),
          account_id: r.account_id,
          category: r.category,
          is_event: r.type === 'out' && r.category === 'Trips & One-Offs',
          merchant: r.merchant,
          tx_date: r.tx_date,
        }))
      );
      onClose();
    } finally {
      setCommitting(false);
    }
  }

  if (rows === null) {
    return (
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="import-raw-text" className="micro text-obs-muted">
              Paste Bank / SMS Lines
            </label>
            <button
              type="button"
              onClick={() => {
                setParseError('');
                setRawText(SAMPLE_STATEMENT_TEXT);
              }}
              className="text-[11px] font-semibold text-obs-accent outline-none hover:opacity-80 focus-visible:underline"
            >
              Load Sample
            </button>
          </div>
          <textarea
            id="import-raw-text"
            name="raw-statement"
            rows={7}
            value={rawText}
            onChange={(e) => {
              setParseError('');
              setRawText(e.target.value);
            }}
            placeholder={`2026-12-27 | Coffee | -150 | Wallet\nBPI: Paid PHP 480.00 to Jollibee on Dec 25, 2026`}
            className="w-full rounded-xl border border-obs-line-strong bg-obs-bg p-3.5 text-[16px] leading-relaxed text-obs-ink outline-none placeholder:text-zinc-500 focus:border-white/40"
          />
          <p className="mt-1.5 text-[11px] font-medium text-obs-muted">
            Parsed locally on-device. Supports pipe-separated rows and BPI / GCash / Maya alerts.
          </p>
        </div>

        {parseError && (
          <p className="rounded-xl border border-obs-loss/40 bg-obs-loss/10 px-3 py-2 text-xs text-obs-loss">
            {parseError}
          </p>
        )}

        <button
          type="button"
          disabled={!rawText.trim()}
          onClick={handleParse}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-obs-accent text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ClipboardPaste className="h-4 w-4" strokeWidth={2.25} />
          <span>Parse Lines</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setRows(null)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-obs-muted outline-none hover:text-obs-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Edit Text</span>
        </button>
        <div className="flex items-center gap-2 text-[11px] font-medium">
          {dupCount > 0 && (
            <span className="num rounded-md border border-amber-400/35 bg-amber-400/12 px-1.5 py-0.5 font-semibold text-amber-300">
              {dupCount} DUP?
            </span>
          )}
          <span className="num text-obs-muted">
            {selectedRows.length}/{rows.length} selected
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {rows.map((row) => {
          const catList = row.type === 'in' ? IN_SOURCES : OUT_CATEGORIES;
          return (
            <div
              key={row.id}
              className={`rounded-2xl border p-3 transition-colors ${
                row.checked
                  ? 'border-obs-line-strong bg-obs-bg'
                  : 'border-obs-line bg-obs-bg/50 opacity-65'
              }`}
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={row.checked}
                  onClick={() => updateRow(row.id, { checked: !row.checked })}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-obs-ink outline-none"
                >
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-md border ${
                      row.checked
                        ? 'border-white bg-white text-[#070709]'
                        : 'border-obs-line-strong bg-obs-surface'
                    }`}
                  >
                    {row.checked && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                  </span>
                  <span>{row.checked ? 'Include' : 'Skipped'}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  {row.isDuplicate && (
                    <span className="num rounded-md border border-amber-400/35 bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">
                      [DUP?]
                    </span>
                  )}
                  <div className="inline-flex rounded-lg border border-obs-line bg-obs-surface p-0.5">
                    {['out', 'in'].map((t) => {
                      const active = row.type === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => updateRow(row.id, { type: t })}
                          className={`num rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                            active
                              ? 'bg-white text-[#070709]'
                              : 'text-obs-muted hover:text-obs-ink'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <input
                  id={`import-merchant-${row.id}`}
                  name={`merchant-${row.id}`}
                  type="text"
                  aria-label="Merchant"
                  value={row.merchant}
                  onChange={(e) => updateRow(row.id, { merchant: e.target.value })}
                  className="h-10 w-full rounded-xl border border-obs-line-strong bg-obs-surface px-3 text-[16px] font-medium text-obs-ink outline-none focus:border-white/40"
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    id={`import-amount-${row.id}`}
                    name={`amount-${row.id}`}
                    type="number"
                    step="any"
                    min="0"
                    inputMode="decimal"
                    aria-label="Amount"
                    value={row.amount}
                    onChange={(e) => updateRow(row.id, { amount: e.target.value })}
                    className={`num h-10 w-full rounded-xl border border-obs-line-strong bg-obs-surface px-3 text-[16px] font-semibold outline-none focus:border-white/40 ${
                      row.type === 'in' ? 'text-gain' : 'text-obs-ink'
                    }`}
                  />
                  <input
                    id={`import-date-${row.id}`}
                    name={`date-${row.id}`}
                    type="date"
                    aria-label="Date"
                    value={row.tx_date}
                    onChange={(e) => updateRow(row.id, { tx_date: e.target.value })}
                    className="num h-10 w-full rounded-xl border border-obs-line-strong bg-obs-surface px-2.5 text-[16px] text-obs-ink [color-scheme:dark] outline-none focus:border-white/40"
                  />
                </div>

                {/* Account chips */}
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                  {accounts.map((acc) => {
                    const active = row.account_id === acc.id;
                    const info = getAccountModalBalance(acc, {
                      currency: 'PHP',
                      context: row.type === 'out' ? 'spend' : 'default',
                    });
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => updateRow(row.id, { account_id: acc.id })}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none transition-colors ${
                          active
                            ? 'border-white/30 bg-white/12 text-white'
                            : 'border-obs-line bg-obs-surface text-obs-muted hover:text-obs-ink'
                        }`}
                      >
                        <BrandLogo
                          name={acc.institution}
                          fallback={acc.name}
                          size="chip"
                          surface="dark"
                          active={active}
                        />
                        <span className="whitespace-nowrap">{info.label}</span>
                        <span
                          aria-hidden="true"
                          className={active ? 'text-white/40' : 'text-zinc-600'}
                        >
                          ·
                        </span>
                        <span
                          className={`num whitespace-nowrap font-mono text-[11px] font-medium ${
                            active ? 'text-zinc-200' : 'text-zinc-400'
                          }`}
                        >
                          {formatCurrency(info.amount, info.currency)}
                          {info.suffix ? ` ${info.suffix}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Category chips */}
                <div className="flex flex-wrap gap-1.5">
                  {catList.map((cat) => {
                    const active = row.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => updateRow(row.id, { category: cat })}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none transition-colors ${
                          active
                            ? 'border-white/30 bg-white/12 text-white'
                            : 'border-obs-line bg-obs-surface/60 text-obs-muted hover:text-obs-ink'
                        }`}
                      >
                        {row.type === 'out' ? formatShortCategory(cat) : cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={selectedRows.length === 0 || committing}
        onClick={handleCommit}
        className="sticky bottom-0 h-12 w-full rounded-xl bg-obs-accent text-sm font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-45"
      >
        {committing ? 'Committing…' : `Commit Selected (${selectedRows.length})`}
      </button>
    </div>
  );
}

export default function ImportStatementModal({ open, onClose }) {
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-statement-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border-t border-obs-line-strong bg-obs-surface md:rounded-2xl md:border">
        <div className="shrink-0 border-b border-obs-line px-4 pt-2 pb-3">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1 w-9 rounded-full bg-obs-line-strong md:hidden"
          />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="micro text-obs-muted">On-Device Parser</p>
              <h2
                id="import-statement-title"
                className="mt-0.5 text-base font-semibold tracking-tight text-obs-ink"
              >
                Import / Paste
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-obs-line bg-obs-bg text-obs-muted outline-none transition-colors hover:text-obs-ink focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-5">
          <StagingBody key="staging-body" onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
