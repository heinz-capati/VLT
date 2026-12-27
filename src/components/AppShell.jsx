import { useCallback, useEffect, useMemo, useState } from 'react';
import { useHashRoute } from '../lib/useHashRoute';
import { useFinance } from '../context/FinanceContext';
import Header from './Header';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import AccountProfileView from './AccountProfileView';
import QuickAddSheet from './QuickAddSheet';
import TransactionDetailSheet from './TransactionDetailSheet';
import HomeView from '../views/HomeView';
import LedgerView from '../views/LedgerView';
import BudgetView from '../views/BudgetView';
import SettingsView from '../views/SettingsView';

const VIEWS = {
  home: HomeView,
  ledger: LedgerView,
  budget: BudgetView,
  settings: SettingsView,
};

export default function AppShell() {
  const { tab, navigate } = useHashRoute();
  const { accounts, transactions } = useFinance();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [tab]);

  const [quickAddConfig, setQuickAddConfig] = useState(null);
  const [activeAccountId, setActiveAccountId] = useState(null);
  const [selectedTxId, setSelectedTxId] = useState(null);
  const [ledgerFilter, setLedgerFilter] = useState(null);

  const openQuickAdd = useCallback((cfg = {}) => {
    setQuickAddConfig({
      mode: cfg.mode || 'out',
      accountId: cfg.accountId || null,
    });
  }, []);

  const openAccountProfile = useCallback((acc) => {
    if (acc?.id) {
      setActiveAccountId(acc.id);
    }
  }, []);

  const openTransactionDetail = useCallback((tx) => {
    if (tx?.id) {
      setSelectedTxId(tx.id);
    }
  }, []);

  const handleViewStatement = useCallback(
    (account) => {
      setActiveAccountId(null);
      setLedgerFilter({ query: account.name, token: Date.now() });
      navigate('ledger');
    },
    [navigate]
  );

  const activeAccount = useMemo(() => {
    if (!activeAccountId) return null;
    return accounts.find((a) => a.id === activeAccountId) ?? null;
  }, [accounts, activeAccountId]);

  const selectedTx = useMemo(() => {
    if (!selectedTxId) return null;
    return transactions.find((t) => t.id === selectedTxId) ?? null;
  }, [transactions, selectedTxId]);

  const ActiveView = VIEWS[tab] ?? HomeView;
  const childSheetOpen = Boolean(quickAddConfig || selectedTxId);

  return (
    <div className="min-h-dvh bg-obs-bg overscroll-none md:flex">
      <Sidebar tab={tab} onNavigate={navigate} onAdd={() => openQuickAdd()} />

      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-obs-bg md:max-w-none md:pl-[72px] lg:pl-56">
        <Header tab={tab} onNavigate={navigate} onOpenAccount={openAccountProfile} />

        <main key={tab} className="flex flex-1 flex-col">
          <ActiveView
            onNavigate={navigate}
            onAdd={() => openQuickAdd()}
            onOpenQuickAdd={openQuickAdd}
            onOpenAccount={openAccountProfile}
            onSelectTransaction={openTransactionDetail}
            initialFilter={tab === 'ledger' ? ledgerFilter : null}
          />
        </main>
      </div>

      <BottomNav tab={tab} onNavigate={navigate} onAdd={() => openQuickAdd()} />

      <AccountProfileView
        account={activeAccount}
        disableEscape={childSheetOpen}
        onClose={() => setActiveAccountId(null)}
        onSelectAccount={openAccountProfile}
        onOpenQuickAdd={openQuickAdd}
        onSelectTransaction={openTransactionDetail}
        onViewStatement={handleViewStatement}
      />

      <QuickAddSheet
        open={Boolean(quickAddConfig)}
        initialMode={quickAddConfig?.mode ?? 'out'}
        initialAccountId={quickAddConfig?.accountId ?? null}
        onClose={() => setQuickAddConfig(null)}
      />

      <TransactionDetailSheet
        transaction={selectedTx}
        onClose={() => setSelectedTxId(null)}
      />
    </div>
  );
}
