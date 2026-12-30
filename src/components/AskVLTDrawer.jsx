import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Loader2,
  Mic,
  MicOff,
  Terminal,
  X,
} from 'lucide-react';
import BrandLogo from './BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { supabase } from '../lib/supabase';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { IN_SOURCES, OUT_CATEGORIES } from '../lib/seedData';
import {
  addDaysLocal,
  formatCurrency,
  formatShortCategory,
  formatTickerPHP,
  getAccountModalBalance,
  getLocalDateString,
  getNextDueInfo,
  getPhpValue,
  getVaultHoldingAmount,
  isMultiCurrencyVault,
} from '../lib/format';

const VERDICT_STYLES = {
  Comfortable: {
    pill: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400',
    dot: 'bg-emerald-400',
  },
  'Tight — Doable': {
    pill: 'border-amber-500/30 bg-amber-500/12 text-amber-300',
    dot: 'bg-amber-400',
  },
  'Risky — Dips Into Reserves': {
    pill: 'border-orange-500/30 bg-orange-500/12 text-orange-300',
    dot: 'bg-orange-400',
  },
  'Not Affordable': {
    pill: 'border-rose-500/30 bg-rose-500/12 text-rose-400',
    dot: 'bg-rose-400',
  },
};

const QUICK_PROMPTS = [
  'Can I afford a ₱4,500 purchase?',
  'Compare ₱4,500 vs ₱8,300',
  'Spent ₱185 on coffee via GCash',
];

function matchAccountByName(accounts, nameHint, fallbackPool = accounts) {
  const hint = String(nameHint || '').trim().toLowerCase();
  if (hint) {
    const exact = accounts.find((a) => a.name.toLowerCase() === hint);
    if (exact) return exact;
    const partial = accounts.find(
      (a) =>
        a.name.toLowerCase().includes(hint) ||
        hint.includes(a.name.toLowerCase()) ||
        a.institution.toLowerCase().includes(hint)
    );
    if (partial) return partial;
  }
  return fallbackPool[0] || accounts[0] || null;
}

function normalizeDraftTransaction(raw, accounts) {
  const type = raw?.type === 'in' || raw?.type === 'move' ? raw.type : 'out';
  const nonReserve = accounts.filter((a) => a.tier !== 'reserve');
  const nonLiability = accounts.filter((a) => a.tier !== 'liability');

  const fromAcc = matchAccountByName(
    accounts,
    raw?.account,
    type === 'in' ? nonLiability : nonReserve
  );
  const toAcc =
    type === 'move'
      ? matchAccountByName(
          accounts,
          raw?.toAccount,
          accounts.filter((a) => a.id !== fromAcc?.id)
        )
      : null;

  const validCats = type === 'in' ? IN_SOURCES : OUT_CATEGORIES;
  const fallbackCat = type === 'in' ? IN_SOURCES[0] : type === 'move' ? 'Transfer' : OUT_CATEGORIES[0];
  const matchedCat =
    type === 'move'
      ? 'Transfer'
      : validCats.find((c) => c.toLowerCase() === String(raw?.category || '').toLowerCase()) ||
        fallbackCat;

  return {
    id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    amount: String(Math.max(0, Number(raw?.amount) || 0) || ''),
    fee: String(Math.max(0, Number(raw?.fee) || 0) || ''),
    accountId: fromAcc?.id ?? '',
    toAccountId: toAcc?.id ?? '',
    category: matchedCat,
    merchant: String(raw?.merchant || '').trim(),
    note: String(raw?.note || '').trim(),
    status: 'pending', // 'pending' | 'confirmed' | 'dismissed'
  };
}

function DarkAccountDropdown({
  id,
  label,
  accounts,
  selectedId,
  balanceContext = 'default',
  onSelect,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selected = accounts.find((a) => a.id === selectedId) ?? accounts[0] ?? null;
  const selectedInfo = selected
    ? getAccountModalBalance(selected, { currency: 'PHP', context: balanceContext })
    : null;

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div ref={ref} className="relative min-w-0">
      <span className="mb-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-zinc-500">
        {label}
      </span>
      <button
        id={id}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#070709] px-2.5 text-left text-xs font-medium text-white outline-none transition-colors hover:border-white/25 focus-visible:border-white/35"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {selected && (
            <BrandLogo
              name={selected.institution}
              fallback={selected.name}
              size="chip"
              surface="dark"
              active
            />
          )}
          <span className="truncate">{selectedInfo?.label ?? 'Select'}</span>
          {selectedInfo && (
            <>
              <span aria-hidden="true" className="shrink-0 text-zinc-600">
                ·
              </span>
              <span className="num shrink-0 font-mono text-[11px] font-medium text-zinc-400">
                {formatCurrency(selectedInfo.amount, selectedInfo.currency)}
                {selectedInfo.suffix ? ` ${selectedInfo.suffix}` : ''}
              </span>
            </>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={1.85}
        />
      </button>

      {open && (
        <ul className="no-scrollbar absolute left-0 right-0 z-20 mt-1 max-h-48 overflow-y-auto rounded-xl border border-white/15 bg-[#111113] p-1 shadow-2xl">
          {accounts.map((acc) => {
            const active = acc.id === selected?.id;
            const info = getAccountModalBalance(acc, {
              currency: 'PHP',
              context: balanceContext,
            });
            return (
              <li key={acc.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(acc.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-xs outline-none transition-colors ${
                    active
                      ? 'bg-white/12 font-semibold text-white'
                      : 'text-zinc-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <BrandLogo
                      name={acc.institution}
                      fallback={acc.name}
                      size="chip"
                      surface="dark"
                      active={active}
                    />
                    <span className="truncate">{info.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="num font-mono text-[11px] font-medium text-zinc-400">
                      {formatCurrency(info.amount, info.currency)}
                      {info.suffix ? ` ${info.suffix}` : ''}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-white" strokeWidth={2.25} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function DraftBalancePreview({ account, delta }) {
  if (!account || !Number.isFinite(delta) || delta === 0) return null;
  const isVault = isMultiCurrencyVault(account);
  const currency = isVault ? 'PHP' : String(account.currency || 'PHP').trim().toUpperCase();
  const current = isVault ? getVaultHoldingAmount(account, 'PHP') : Number(account.balance || 0);
  const isLiability = account.tier === 'liability';
  const creditLimit = Number(account.credit_limit || 0);

  if (isLiability) {
    const nextOwed = Math.round((current + delta) * 100) / 100;
    const exceedsLimit = creditLimit > 0 && delta > 0 && nextOwed > creditLimit;
    const overpaid = delta < 0 && nextOwed < 0;
    return (
      <p
        className={`num mt-1 font-mono text-[11px] font-medium ${
          exceedsLimit
            ? 'text-obs-loss'
            : overpaid
              ? 'text-amber-400'
              : 'text-zinc-400'
        }`}
      >
        Owed: {formatCurrency(current, currency)} → {formatCurrency(nextOwed, currency)}
        {exceedsLimit ? ' · Exceeds limit' : overpaid ? ' · Overpayment' : ''}
      </p>
    );
  }

  const projected = Math.round((current + delta) * 100) / 100;
  const exceeds = delta < 0 && projected < 0;
  return (
    <p
      className={`num mt-1 font-mono text-[11px] font-medium ${
        exceeds ? 'text-obs-loss' : 'text-zinc-400'
      }`}
    >
      {formatCurrency(current, currency)} → {formatCurrency(projected, currency)}
      {exceeds ? ' · Exceeds available' : ''}
    </p>
  );
}

function TransactionConfirmCard({ draft, accounts, onChange, onConfirm, onDismiss }) {
  if (draft.status === 'dismissed') return null;

  if (draft.status === 'confirmed') {
    const accName = accounts.find((a) => a.id === draft.accountId)?.name ?? 'Account';
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs">
        <span className="flex min-w-0 items-center gap-2 text-gain">
          <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
          <span className="truncate font-semibold">
            {draft.merchant || draft.category} · {formatTickerPHP(Number(draft.amount) || 0)}
          </span>
        </span>
        <span className="num shrink-0 text-[11px] font-medium text-emerald-300/80">
          {accName} · Saved
        </span>
      </div>
    );
  }

  const categories = draft.type === 'in' ? IN_SOURCES : OUT_CATEGORIES;
  const amountNum = Number(draft.amount) || 0;
  const feeNum = draft.type === 'move' ? Math.max(0, Number(draft.fee) || 0) : 0;
  const fromAccountObj = accounts.find((a) => a.id === draft.accountId) ?? accounts[0] ?? null;
  const toAccountObj = accounts.find((a) => a.id === draft.toAccountId) ?? accounts[0] ?? null;
  const canConfirm =
    amountNum > 0 &&
    Boolean(draft.accountId) &&
    (draft.type !== 'move' || (Boolean(draft.toAccountId) && draft.toAccountId !== draft.accountId));

  return (
    <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#111113] p-3">
      {/* Type toggle + dismiss */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-white/10 bg-[#070709] p-0.5">
          {['out', 'in', 'move'].map((t) => {
            const active = draft.type === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  const nextCat =
                    t === 'in'
                      ? IN_SOURCES[0]
                      : t === 'move'
                        ? 'Transfer'
                        : OUT_CATEGORIES[0];
                  const altDest =
                    t === 'move' && !draft.toAccountId
                      ? accounts.find((a) => a.id !== draft.accountId)?.id ?? ''
                      : draft.toAccountId;
                  onChange({ type: t, category: nextCat, toAccountId: altDest });
                }}
                className={`num rounded-md px-2.5 py-1 text-[11px] font-bold uppercase outline-none transition-colors ${
                  active ? 'bg-white text-[#070709]' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss proposed transaction"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 outline-none transition-colors hover:bg-white/[0.06] hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>

      {/* Merchant & Amount */}
      <div className="grid grid-cols-5 gap-2">
        <div className="col-span-3">
          <label
            htmlFor={`${draft.id}-merchant`}
            className="mb-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-zinc-500"
          >
            Merchant
          </label>
          <input
            id={`${draft.id}-merchant`}
            name={`${draft.id}-merchant`}
            type="text"
            value={draft.merchant}
            onChange={(e) => onChange({ merchant: e.target.value })}
            placeholder="Description"
            className="h-10 w-full rounded-xl border border-white/10 bg-[#070709] px-2.5 text-[16px] text-white [color-scheme:dark] outline-none placeholder:text-zinc-500 focus:border-white/30"
          />
        </div>
        <div className="col-span-2">
          <label
            htmlFor={`${draft.id}-amount`}
            className="mb-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-zinc-500"
          >
            Amount
          </label>
          <input
            id={`${draft.id}-amount`}
            name={`${draft.id}-amount`}
            type="number"
            step="any"
            min="0"
            inputMode="decimal"
            value={draft.amount}
            onChange={(e) => onChange({ amount: e.target.value })}
            placeholder="0.00"
            className="num h-10 w-full rounded-xl border border-white/10 bg-[#070709] px-2.5 text-[16px] font-semibold text-white [color-scheme:dark] outline-none placeholder:text-zinc-500 focus:border-white/30"
          />
        </div>
      </div>

      {/* Account pickers */}
      {draft.type === 'move' ? (
        <div className="space-y-2">
          <div>
            <DarkAccountDropdown
              id={`${draft.id}-from`}
              label="From"
              accounts={accounts}
              selectedId={draft.accountId}
              onSelect={(accountId) => onChange({ accountId })}
            />
            {amountNum > 0 && fromAccountObj && (
              <DraftBalancePreview
                account={fromAccountObj}
                delta={
                  fromAccountObj.tier === 'liability'
                    ? amountNum + feeNum
                    : -(amountNum + feeNum)
                }
              />
            )}
          </div>
          <div>
            <DarkAccountDropdown
              id={`${draft.id}-to`}
              label="To"
              accounts={accounts}
              selectedId={draft.toAccountId}
              balanceContext="repay"
              onSelect={(toAccountId) => onChange({ toAccountId })}
            />
            {amountNum > 0 && toAccountObj && fromAccountObj && draft.toAccountId !== draft.accountId && (
              <DraftBalancePreview
                account={toAccountObj}
                delta={
                  ((amountNum * (isMultiCurrencyVault(fromAccountObj) ? 1 : fromAccountObj.fx_rate || 1)) /
                    (isMultiCurrencyVault(toAccountObj) ? 1 : toAccountObj.fx_rate || 1)) *
                  (toAccountObj.tier === 'liability' ? -1 : 1)
                }
              />
            )}
          </div>
          <div>
            <label
              htmlFor={`${draft.id}-fee`}
              className="mb-1 block font-mono text-[11px] uppercase tracking-[0.08em] text-zinc-500"
            >
              Fee (Optional)
            </label>
            <input
              id={`${draft.id}-fee`}
              name={`${draft.id}-fee`}
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              value={draft.fee}
              onChange={(e) => onChange({ fee: e.target.value })}
              placeholder="0.00"
              className="num h-10 w-full rounded-xl border border-white/10 bg-[#070709] px-2.5 text-[16px] text-white [color-scheme:dark] outline-none placeholder:text-zinc-500 focus:border-white/30"
            />
          </div>
        </div>
      ) : (
        <div>
          <DarkAccountDropdown
            id={`${draft.id}-acc`}
            label={draft.type === 'in' ? 'To Account' : 'From Account'}
            accounts={accounts}
            selectedId={draft.accountId}
            balanceContext={draft.type === 'out' ? 'spend' : 'default'}
            onSelect={(accountId) => onChange({ accountId })}
          />
          {amountNum > 0 && fromAccountObj && (
            <DraftBalancePreview
              account={fromAccountObj}
              delta={
                draft.type === 'in'
                  ? fromAccountObj.tier === 'liability'
                    ? -amountNum
                    : amountNum
                  : fromAccountObj.tier === 'liability'
                    ? amountNum
                    : -amountNum
              }
            />
          )}
        </div>
      )}

      {/* Category pills (out / in only) */}
      {draft.type !== 'move' && (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const active = draft.category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ category: cat })}
                className={`rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none transition-colors ${
                  active
                    ? 'border-white/30 bg-white/12 text-white'
                    : 'border-white/10 bg-[#070709] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {draft.type === 'out' ? formatShortCategory(cat) : cat}
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        disabled={!canConfirm}
        onClick={onConfirm}
        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-obs-accent text-xs font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
        <span>Confirm</span>
      </button>
    </div>
  );
}

export default function AskVLTDrawer({ open, onClose }) {
  const { session } = useAuth();
  const {
    accounts,
    transactions,
    budgets,
    monthlyBurn,
    metrics,
    recurringRules,
    addTransaction,
  } = useFinance();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');

  const scrollEndRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const voiceTranscriptRef = useRef('');
  const sendMessageRef = useRef(null);
  const inFlightControllerRef = useRef(null);

  const cleanupRecognition = ({ abort = true } = {}) => {
    const active = recognitionRef.current;
    recognitionRef.current = null;
    if (active) {
      active.onstart = null;
      active.onresult = null;
      active.onerror = null;
      active.onend = null;
      if (abort) {
        try {
          active.abort();
        } catch {
          // ignore abort errors
        }
      }
    }
    voiceTranscriptRef.current = '';
    isListeningRef.current = false;
    setListening(false);
  };

  useBodyScrollLock(open);

  useEffect(() => {
    return () => {
      cleanupRecognition({ abort: true });
      if (inFlightControllerRef.current) {
        inFlightControllerRef.current.abort();
        inFlightControllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      if (inFlightControllerRef.current) {
        inFlightControllerRef.current.abort();
        inFlightControllerRef.current = null;
      }
      cleanupRecognition({ abort: true });
      setSending(false);
      setVoiceNote('');
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 80);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages, sending]);

  const snapshot = useMemo(() => {
    const spendableAccounts = accounts
      .filter((a) => a.tier === 'spendable')
      .map((a) => ({
        name: a.name,
        institution: a.institution,
        currency: a.currency,
        balancePhp: Math.round(getPhpValue(a) * 100) / 100,
      }));

    const liabilities = accounts
      .filter((a) => a.tier === 'liability')
      .map((a) => {
        const owedPhp = Math.round(getPhpValue(a) * 100) / 100;
        const limit = Number(a.credit_limit || 0);
        return {
          name: a.name,
          owedPhp,
          creditLimitPhp: limit > 0 ? limit : null,
          remainingLimitPhp: limit > 0 ? Math.max(0, Math.round((limit - owedPhp) * 100) / 100) : null,
          dueDate: a.due_date || null,
        };
      });

    const reserveAccounts = accounts
      .filter((a) => a.tier === 'reserve')
      .map((a) => ({
        name: a.name,
        balancePhp: Math.round(getPhpValue(a) * 100) / 100,
        policy: 'DO NOT TOUCH unless emergency',
      }));

    const recurringBills = recurringRules
      .filter((r) => r.active)
      .map((r) => {
        const due = getNextDueInfo(r);
        return {
          name: r.name,
          amountPhp: Number(r.amount || 0),
          dueDate: due.dateLabel,
          daysUntil: due.daysUntil,
          status: due.status,
          isPaidThisMonth: due.isPaidThisMonth,
        };
      })
      .sort((a, b) => a.daysUntil - b.daysUntil);

    const unpaidRecurring = recurringBills.filter((b) => !b.isPaidThisMonth);

    const cutoff30 = addDaysLocal(getLocalDateString(), -30);
    const recentTransactions30d = transactions
      .filter((tx) => {
        if (!tx?.tx_date || tx.tx_date < cutoff30) return false;
        if (tx.type === 'out') return true;
        if (tx.type === 'move' && tx.fee > 0) return true;
        return false;
      })
      .map((tx) => ({
        tx_date: tx.tx_date,
        type: tx.type,
        phpAmount:
          tx.type === 'move'
            ? Number(tx.fee || 0) * Number(tx.fx_rate || 1)
            : Number(tx.php_amount || tx.amount || 0),
      }));

    return {
      today: getLocalDateString(),
      grossLiquidity: Math.round(metrics.grossLiquidity * 100) / 100,
      totalLiabilities: Math.round(metrics.liabilities * 100) / 100,
      netLiquidity: Math.round(metrics.netLiquidity * 100) / 100,
      reserveTotal: Math.round(metrics.reserve * 100) / 100,
      atWorkTotal: Math.round(metrics.atWork * 100) / 100,
      netWorth: Math.round(metrics.netWorth * 100) / 100,
      spendableAccounts,
      liabilities,
      reserveAccounts,
      recurringBills,
      unpaidRecurring,
      recentTransactions30d,
      regularBurn: Math.round((monthlyBurn?.operatingBurn || 0) * 100) / 100,
      budgets: budgets.map((b) => ({
        category: b.category,
        monthlyCap: Number(b.monthly_cap || 0),
      })),
    };
  }, [accounts, transactions, budgets, monthlyBurn, metrics, recurringRules]);

  if (!open) return null;

  async function sendMessage(rawText) {
    const text = String(rawText ?? input).trim();
    if (!text || sending) return;

    cleanupRecognition({ abort: true });

    const historyPayload = messages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((curr) => [...curr, userMsg]);
    setInput('');
    setVoiceNote('');
    setSending(true);

    const controller = new AbortController();
    inFlightControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);

    try {
      let accessToken = session?.access_token || '';
      if (!accessToken && supabase) {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData?.session?.access_token || '';
      }

      const headers = { 'Content-Type': 'application/json' };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          incomeProfile: 'irregular',
          snapshot,
        }),
      });

      const rawBody = await response.text();
      let data = null;
      if (rawBody.trim()) {
        try {
          data = JSON.parse(rawBody);
        } catch {
          data = null;
        }
      }

      if (!response.ok || data?.error) {
        console.error('[Ask V Error]', {
          status: response.status,
          body: rawBody,
        });
        const errMsg =
          data?.error ||
          rawBody.trim().slice(0, 240) ||
          `Request failed (HTTP ${response.status}).`;
        setMessages((curr) => [
          ...curr,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            isError: true,
            text: errMsg,
            transactions: [],
          },
        ]);
        return;
      }

      const payload = data ?? {};
      const drafts = Array.isArray(payload.transactions)
        ? payload.transactions.map((t) => normalizeDraftTransaction(t, accounts))
        : [];

      setMessages((curr) => [
        ...curr,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          intent: payload.intent || 'analysis',
          verdict: payload.verdict || null,
          remainingBuffer:
            payload.remainingBuffer !== null &&
            payload.remainingBuffer !== undefined &&
            Number.isFinite(Number(payload.remainingBuffer))
              ? Number(payload.remainingBuffer)
              : null,
          suggestedAccount: payload.suggestedAccount || null,
          text: payload.reply || 'Done.',
          model: payload.model || '',
          transactions: drafts,
        },
      ]);
    } catch (err) {
      const isAbort = err?.name === 'AbortError';
      console.error('[Ask V Error]', {
        status: timedOut ? 'TIMEOUT' : isAbort ? 'ABORTED' : 'NETWORK',
        error: err,
      });
      if (isAbort && !timedOut) {
        return;
      }
      setMessages((curr) => [
        ...curr,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          isError: true,
          text: timedOut
            ? 'Request timed out after 15s. Please try again.'
            : err?.message || 'Could not reach /api/assistant. Check your connection or server config.',
          transactions: [],
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      if (inFlightControllerRef.current === controller) {
        inFlightControllerRef.current = null;
      }
      setSending(false);
    }
  }

  sendMessageRef.current = sendMessage;

  function updateDraft(msgId, draftId, patch) {
    setMessages((curr) =>
      curr.map((msg) => {
        if (msg.id !== msgId) return msg;
        return {
          ...msg,
          transactions: msg.transactions.map((d) =>
            d.id === draftId ? { ...d, ...patch } : d
          ),
        };
      })
    );
  }

  async function confirmDraft(msgId, draft) {
    const amountNum = Math.abs(Number(draft.amount) || 0);
    if (amountNum <= 0 || !draft.accountId) return;

    if (draft.type === 'out') {
      await addTransaction({
        type: 'out',
        amount: amountNum,
        from_account_id: draft.accountId,
        category: draft.category || OUT_CATEGORIES[0],
        is_event: draft.category === 'Trips & One-Offs',
        merchant: draft.merchant || draft.category || 'Expense',
        tx_date: getLocalDateString(),
      });
    } else if (draft.type === 'in') {
      await addTransaction({
        type: 'in',
        amount: amountNum,
        to_account_id: draft.accountId,
        category: draft.category || IN_SOURCES[0],
        merchant: draft.merchant || draft.category || 'Inflow',
        tx_date: getLocalDateString(),
      });
    } else if (draft.type === 'move') {
      if (!draft.toAccountId || draft.toAccountId === draft.accountId) return;
      const fromName = accounts.find((a) => a.id === draft.accountId)?.name ?? 'Account';
      const toName = accounts.find((a) => a.id === draft.toAccountId)?.name ?? 'Account';
      await addTransaction({
        type: 'move',
        amount: amountNum,
        fee: Math.max(0, Number(draft.fee) || 0),
        from_account_id: draft.accountId,
        to_account_id: draft.toAccountId,
        category: 'Transfer',
        merchant: draft.merchant || `${fromName} → ${toName}`,
        tx_date: getLocalDateString(),
      });
    }

    updateDraft(msgId, draft.id, { status: 'confirmed' });
  }

  async function confirmAllInMessage(msgId, drafts) {
    const pending = drafts.filter((d) => d.status === 'pending');
    for (const draft of pending) {
      await confirmDraft(msgId, draft);
    }
  }

  function toggleVoice() {
    setVoiceNote('');
    if (isListeningRef.current) {
      const captured = voiceTranscriptRef.current.trim();
      cleanupRecognition({ abort: true });
      setVoiceNote('');
      if (captured) {
        sendMessageRef.current?.(captured);
      }
      return;
    }

    if (sending) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Voice dictation is not supported on this browser.');
      return;
    }

    // Always abort/clear any lingering session and instantiate a fresh instance per turn
    cleanupRecognition({ abort: true });

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-PH';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      const baseText = input.trim();
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        if (recognitionRef.current !== recognition) return;
        isListeningRef.current = true;
        setListening(true);
        setVoiceNote('Listening…');
      };

      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition) return;
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0]?.transcript || '';
        }
        const combined = [baseText, transcript.trim()].filter(Boolean).join(' ');
        voiceTranscriptRef.current = combined;
        setInput(combined);
      };

      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        const code = event?.error;
        cleanupRecognition({ abort: false });
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceNote('Microphone permission denied.');
        } else if (code === 'no-speech') {
          setVoiceNote('No speech detected. Tap mic to retry.');
        } else if (code === 'aborted') {
          setVoiceNote('');
        } else {
          setVoiceNote('Voice input unavailable.');
        }
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        const finalTranscript = voiceTranscriptRef.current.trim();
        cleanupRecognition({ abort: false });
        setVoiceNote('');
        if (finalTranscript) {
          sendMessageRef.current?.(finalTranscript);
        }
      };

      recognition.start();
    } catch {
      cleanupRecognition({ abort: true });
      setVoiceNote('Could not start microphone.');
    }
  }

  const netText =
    metrics.netLiquidity < 0
      ? `-${formatTickerPHP(Math.abs(metrics.netLiquidity))}`
      : formatTickerPHP(metrics.netLiquidity);
  const debtText = formatTickerPHP(metrics.liabilities);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-vlt-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-[88dvh] max-h-[88dvh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-[#0E0F12] shadow-2xl md:h-[640px] md:max-h-[82dvh] md:max-w-[520px] md:rounded-2xl md:border md:border-white/10">
        {/* Minimal Header */}
        <div className="shrink-0 border-b border-white/[0.08] px-4 pt-2 pb-3">
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1 w-9 rounded-full bg-white/15 md:hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#38BDF8]">
                <Terminal className="h-4 w-4" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                <h2
                  id="ask-vlt-title"
                  className="truncate font-mono text-xs font-bold tracking-[0.12em] text-white"
                >
                  V
                </h2>
                <p className="num truncate font-mono text-[11px] font-medium text-zinc-400">
                  <span className={metrics.netLiquidity < 0 ? 'text-obs-loss' : 'text-zinc-300'}>
                    Net {netText}
                  </span>{' '}
                  · <span className={metrics.liabilities > 0 ? 'text-obs-loss' : 'text-zinc-400'}>Debt {debtText}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask V"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#070709] text-zinc-400 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-obs-accent"
            >
              <X className="h-4 w-4" strokeWidth={1.85} />
            </button>
          </div>
        </div>

        {/* Rolling Chat Thread */}
        <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="space-y-4 pt-4">
              <div className="text-center">
                <p className="text-sm font-semibold text-white">
                  Affordability checks &amp; fast logging
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  Grounded in your live spendable cash, debt, reserves, and upcoming bills.
                </p>
              </div>

              <div className="space-y-2">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage(prompt)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#111113] px-3.5 py-2.5 text-left text-xs font-medium text-zinc-200 outline-none transition-colors hover:border-white/20 hover:text-white focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="truncate">{prompt}</span>
                    <ArrowUp className="h-3.5 w-3.5 shrink-0 rotate-45 text-zinc-500" strokeWidth={2} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm leading-relaxed text-white">
                    {msg.text}
                  </div>
                </div>
              );
            }

            const pendingDrafts = (msg.transactions ?? []).filter((d) => d.status === 'pending');
            const verdictStyle = msg.verdict && !msg.isError ? VERDICT_STYLES[msg.verdict] : null;
            const hasMeta =
              !msg.isError &&
              (msg.remainingBuffer !== null && msg.remainingBuffer !== undefined ||
                Boolean(msg.suggestedAccount));

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="w-full max-w-[94%] space-y-2.5">
                  <div
                    className={`rounded-2xl rounded-bl-sm border px-3.5 py-2.5 text-sm leading-relaxed ${
                      msg.isError
                        ? 'border-rose-500/35 bg-rose-500/10 text-obs-loss'
                        : 'border-white/[0.08] bg-[#111113] text-zinc-100'
                    }`}
                  >
                    {verdictStyle && (
                      <div className="mb-2 space-y-1.5 border-b border-white/[0.07] pb-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-tight ${verdictStyle.pill}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${verdictStyle.dot}`}
                          />
                          <span>{msg.verdict}</span>
                        </span>

                        {hasMeta && (
                          <p className="num flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] font-medium text-zinc-400">
                            {msg.remainingBuffer !== null && msg.remainingBuffer !== undefined && (
                              <span>
                                Remaining:{' '}
                                <span
                                  className={
                                    msg.remainingBuffer < 0 ? 'text-obs-loss' : 'text-zinc-200'
                                  }
                                >
                                  {msg.remainingBuffer < 0
                                    ? `-${formatTickerPHP(Math.abs(msg.remainingBuffer))}`
                                    : formatTickerPHP(msg.remainingBuffer)}
                                </span>
                              </span>
                            )}
                            {msg.remainingBuffer !== null &&
                              msg.remainingBuffer !== undefined &&
                              msg.suggestedAccount && <span aria-hidden="true">·</span>}
                            {msg.suggestedAccount && (
                              <span>
                                Pay via: <span className="text-zinc-200">{msg.suggestedAccount}</span>
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    )}

                    <p className="whitespace-pre-line">{msg.text}</p>
                  </div>

                  {Array.isArray(msg.transactions) && msg.transactions.length > 0 && (
                    <div className="space-y-2">
                      {msg.transactions.map((draft) => (
                        <TransactionConfirmCard
                          key={draft.id}
                          draft={draft}
                          accounts={accounts}
                          onChange={(patch) => updateDraft(msg.id, draft.id, patch)}
                          onConfirm={() => confirmDraft(msg.id, draft)}
                          onDismiss={() => updateDraft(msg.id, draft.id, { status: 'dismissed' })}
                        />
                      ))}

                      {pendingDrafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => confirmAllInMessage(msg.id, msg.transactions)}
                          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-obs-accent text-xs font-bold text-obs-accent-fg outline-none transition-opacity hover:opacity-90"
                        >
                          <Check className="h-4 w-4" strokeWidth={2.5} />
                          <span>Confirm All ({pendingDrafts.length})</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#111113] px-3.5 py-2.5 font-mono text-[11px] text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#38BDF8]" strokeWidth={2.25} />
                <span>Analyzing snapshot…</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Sticky Input Bar */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage(input);
          }}
          className="shrink-0 border-t border-white/[0.08] bg-[#0E0F12] px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]"
        >
          {voiceNote && (
            <p className="mb-1.5 font-mono text-[11px] font-medium text-zinc-400">
              {voiceNote}
            </p>
          )}
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              id="ask-vlt-input"
              name="ask-vlt-input"
              type="text"
              autoComplete="off"
              maxLength={500}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask V or log an entry…"
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#070709] px-3.5 text-[16px] text-white [color-scheme:dark] outline-none placeholder:text-zinc-500 focus:border-white/30"
            />

            <button
              type="button"
              onClick={toggleVoice}
              disabled={sending}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              aria-pressed={listening}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-40 ${
                listening
                  ? 'animate-pulse border-rose-500/50 bg-rose-500/15 text-obs-loss'
                  : 'border-white/10 bg-[#111113] text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" strokeWidth={2} />
              ) : (
                <Mic className="h-4 w-4" strokeWidth={2} />
              )}
            </button>

            <button
              type="submit"
              disabled={!input.trim() || sending}
              aria-label="Send command"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-obs-accent text-obs-accent-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-obs-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
