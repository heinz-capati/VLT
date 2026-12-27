import { useEffect, useMemo, useState } from 'react';
import { ClipboardPaste, Search } from 'lucide-react';
import SplitLayout from '../components/SplitLayout';
import SectionHeader from '../components/SectionHeader';
import RecurringSection from '../components/RecurringSection';
import TransactionList from '../components/TransactionList';
import AccountsSection from '../components/AccountsSection';
import AddAccountModal from '../components/AddAccountModal';
import ImportStatementModal from '../components/ImportStatementModal';
import { useFinance } from '../context/FinanceContext';
import { formatTickerPHP } from '../lib/format';

export default function LedgerView({
  onAdd,
  onOpenAccount,
  onSelectTransaction,
  initialFilter,
}) {
  const { accounts, transactions } = useFinance();
  const [query, setQuery] = useState(initialFilter?.query ?? '');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (initialFilter?.token) {
      setQuery(initialFilter.query ?? '');
    }
  }, [initialFilter?.token, initialFilter?.query]);

  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter((tx) => {
      const fromAcc = accountsById.get(tx.from_account_id);
      const toAcc = accountsById.get(tx.to_account_id);
      const hay = [
        tx.merchant,
        tx.category,
        tx.type,
        tx.is_event ? 'event' : 'regular',
        fromAcc?.name,
        fromAcc?.institution,
        toAcc?.name,
        toAcc?.institution,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [transactions, accountsById, query]);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.institution.toLowerCase().includes(q) ||
        a.currency.toLowerCase().includes(q)
    );
  }, [accounts, query]);

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'in') totalIn += tx.php_amount;
      else if (tx.type === 'out') totalOut += tx.php_amount;
      else if (tx.type === 'move' && tx.fee > 0) totalOut += tx.fee * (tx.fx_rate || 1);
    }
    return { count: filteredTransactions.length, totalIn, totalOut };
  }, [filteredTransactions]);

  const top = (
    <div>
      <div className="grid grid-cols-3 divide-x divide-obs-line">
        <div className="min-w-0 pr-2">
          <p className="micro truncate text-obs-muted">Entries</p>
          <p className="num mt-1 whitespace-nowrap text-[13px] font-semibold text-obs-ink sm:text-base">
            {summary.count}
          </p>
        </div>
        <div className="min-w-0 px-2">
          <p className="micro truncate text-obs-muted">In</p>
          <p
            className={`num mt-1 whitespace-nowrap text-[13px] font-semibold sm:text-base ${
              summary.totalIn > 0 ? 'text-gain' : 'text-obs-ink'
            }`}
          >
            {summary.totalIn > 0 ? `+${formatTickerPHP(summary.totalIn)}` : formatTickerPHP(0)}
          </p>
        </div>
        <div className="min-w-0 pl-2">
          <p className="micro truncate text-obs-muted">Out</p>
          <p
            className={`num mt-1 whitespace-nowrap text-[13px] font-semibold sm:text-base ${
              summary.totalOut > 0 ? 'text-obs-loss' : 'text-obs-ink'
            }`}
          >
            {summary.totalOut > 0 ? `-${formatTickerPHP(summary.totalOut)}` : formatTickerPHP(0)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-obs-muted"
            strokeWidth={1.75}
          />
          <input
            id="ledger-search"
            name="ledger-search"
            type="search"
            aria-label="Search transactions and accounts"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search ledger..."
            className="h-11 w-full rounded-2xl border border-obs-line-strong bg-obs-inset pr-3.5 pl-10 text-base text-obs-ink outline-none placeholder:text-obs-muted/60 focus:border-obs-accent"
          />
        </div>
        <button
          type="button"
          onClick={() => setImportOpen(true)}
          aria-label="Import ledger"
          title="Import ledger"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#111113] text-[#38BDF8] outline-none transition-colors hover:border-[#38BDF8]/60 focus-visible:ring-2 focus-visible:ring-obs-accent"
        >
          <ClipboardPaste className="h-4 w-4" strokeWidth={1.85} />
        </button>
      </div>
    </div>
  );

  return (
    <SplitLayout top={top}>
      <div className="space-y-6 xl:grid xl:grid-cols-5 xl:gap-6 xl:space-y-0">
        <div className="space-y-5 xl:col-span-3">
          <RecurringSection />

          <div>
            <SectionHeader
              title="Transactions"
              actionLabel={query.trim() ? 'Clear Search' : undefined}
              onAction={query.trim() ? () => setQuery('') : undefined}
            />
            <TransactionList
              transactions={filteredTransactions}
              accounts={accounts}
              onSelectTransaction={onSelectTransaction}
              emptyAction={onAdd}
            />
          </div>
        </div>

        <div className="xl:col-span-2">
          <AccountsSection
            accounts={filteredAccounts}
            onSelectAccount={onOpenAccount}
            onAddAccount={() => setAddModalOpen(true)}
          />
        </div>
      </div>

      <AddAccountModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />
      <ImportStatementModal open={importOpen} onClose={() => setImportOpen(false)} />
    </SplitLayout>
  );
}
