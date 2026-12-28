import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Download,
  FileSpreadsheet,
  LogOut,
  RotateCcw,
  Upload,
} from 'lucide-react';
import SplitLayout from '../components/SplitLayout';
import SectionHeader from '../components/SectionHeader';
import BrandMark from '../components/BrandMark';
import CloudAuthModal from '../components/CloudAuthModal';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  downloadJsonBackup,
  downloadLedgerCsv,
  parseBackupJson,
} from '../lib/exportImport';

export default function SettingsView() {
  const { user, previewMode, signOut } = useAuth();
  const {
    accounts,
    snapshots,
    transactions,
    budgets,
    recurringRules,
    importBackupData,
    resetPreviewData,
  } = useFinance();

  const [resetState, setResetState] = useState('idle'); // 'idle' | 'confirm' | 'done'
  const [exportFeedback, setExportFeedback] = useState(null); // 'json' | 'csv' | 'imported' | null
  const [pendingBackup, setPendingBackup] = useState(null);
  const [importError, setImportError] = useState('');
  const [cloudAuthOpen, setCloudAuthOpen] = useState(false);

  const fileInputRef = useRef(null);
  const resetTimerRef = useRef(null);
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  function flashFeedback(key) {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    setExportFeedback(key);
    feedbackTimerRef.current = window.setTimeout(() => setExportFeedback(null), 2400);
  }

  function handleExportJson() {
    downloadJsonBackup({ accounts, snapshots, transactions, budgets, recurringRules });
    flashFeedback('json');
  }

  function handleExportCsv() {
    downloadLedgerCsv(transactions, accounts);
    flashFeedback('csv');
  }

  function handleFileSelected(event) {
    setImportError('');
    setPendingBackup(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseBackupJson(String(reader.result || ''));
        setPendingBackup(parsed);
      } catch (err) {
        setImportError(err.message || 'Could not parse backup file.');
      }
    };
    reader.onerror = () => setImportError('Failed to read selected file.');
    reader.readAsText(file);
  }

  async function handleConfirmRestore() {
    if (!pendingBackup) return;
    await importBackupData(pendingBackup);
    setPendingBackup(null);
    flashFeedback('imported');
  }

  function handleResetTap() {
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);

    if (resetState !== 'confirm') {
      setResetState('confirm');
      resetTimerRef.current = window.setTimeout(() => setResetState('idle'), 4000);
      return;
    }

    resetPreviewData();
    setResetState('done');
    resetTimerRef.current = window.setTimeout(() => setResetState('idle'), 2500);
  }

  const isCloudSynced = Boolean(user && isSupabaseConfigured);

  const top = (
    <div className="flex items-center gap-3.5 pt-16 md:pt-4">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-obs-surface font-mono text-xs font-semibold tracking-tight text-obs-ink ring-1 ring-[#38BDF8]/40">
        HC
      </div>
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold tracking-tight text-obs-ink">
          Heinz Capati
        </p>
        <p className="micro mt-0.5 flex items-center gap-1.5 text-obs-muted">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400"
          />
          <span className="truncate">SYSTEMS ONLINE · PERSONAL VAULT</span>
        </p>
      </div>
    </div>
  );

  return (
    <SplitLayout top={top}>
      <div className="space-y-6 md:grid md:grid-cols-2 md:gap-6 md:space-y-0">
        <div className="space-y-6">
          <div>
            <SectionHeader title="Account" />
            <div className="overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
              <div className="divide-y divide-porc-line">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm font-medium text-porc-ink">Principal</span>
                  <span className="num truncate text-xs text-porc-muted">
                    Heinz Capati
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm font-medium text-porc-ink">Sync Status</span>
                  <span
                    className={`num text-xs ${
                      isCloudSynced ? 'font-semibold text-gain' : 'text-porc-muted'
                    }`}
                  >
                    {isCloudSynced ? 'Cloud Synced' : 'Device Vault'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCloudAuthOpen(true)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-porc-ink outline-none transition-colors hover:bg-porc-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                >
                  <span className="shrink-0">Cloud Sign-In / Sign-Up</span>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="num truncate text-xs font-medium text-porc-muted">
                      {user?.email ? user.email : 'Enable sync'}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-porc-muted" strokeWidth={1.75} />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-porc-ink outline-none transition-colors hover:bg-porc-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                >
                  <span>Sign out</span>
                  <LogOut className="h-4 w-4 text-porc-muted" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>

          <div>
            <SectionHeader title="Security" />
            <div className="overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
              <div className="divide-y divide-porc-line">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm font-medium text-porc-ink">Face ID / Keychain</span>
                  <span className="num text-xs text-porc-muted">iOS Autofill</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm font-medium text-porc-ink">Session</span>
                  <span className="num text-xs text-porc-muted">Persistent</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <SectionHeader title="Data & Export" />
            <div className="overflow-hidden rounded-2xl border border-porc-line bg-porc-surface">
              <div className="divide-y divide-porc-line">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-porc-ink outline-none transition-colors hover:bg-porc-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                >
                  <span className={exportFeedback === 'json' ? 'text-gain' : 'text-porc-ink'}>
                    {exportFeedback === 'json' ? 'Backup exported' : 'Export JSON Backup'}
                  </span>
                  {exportFeedback === 'json' ? (
                    <Check className="h-4 w-4 text-gain" strokeWidth={2.25} />
                  ) : (
                    <Download className="h-4 w-4 text-porc-muted" strokeWidth={1.75} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-porc-ink outline-none transition-colors hover:bg-porc-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                >
                  <span className={exportFeedback === 'csv' ? 'text-gain' : 'text-porc-ink'}>
                    {exportFeedback === 'csv' ? 'CSV exported' : 'Export Ledger CSV'}
                  </span>
                  {exportFeedback === 'csv' ? (
                    <Check className="h-4 w-4 text-gain" strokeWidth={2.25} />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4 text-porc-muted" strokeWidth={1.75} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-porc-ink outline-none transition-colors hover:bg-porc-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                >
                  <span className={exportFeedback === 'imported' ? 'text-gain' : 'text-porc-ink'}>
                    {exportFeedback === 'imported' ? 'Backup restored' : 'Import JSON Backup'}
                  </span>
                  {exportFeedback === 'imported' ? (
                    <Check className="h-4 w-4 text-gain" strokeWidth={2.25} />
                  ) : (
                    <Upload className="h-4 w-4 text-porc-muted" strokeWidth={1.75} />
                  )}
                </button>

                {previewMode && (
                  <button
                    type="button"
                    onClick={handleResetTap}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium outline-none transition-colors hover:bg-porc-inset focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-porc-accent"
                  >
                    <span
                      className={
                        resetState === 'confirm'
                          ? 'font-semibold text-porc-accent'
                          : resetState === 'done'
                            ? 'font-semibold text-gain'
                            : 'text-porc-muted'
                      }
                    >
                      {resetState === 'confirm'
                        ? 'Tap again to confirm'
                        : resetState === 'done'
                          ? 'Starter data restored'
                          : 'Reset Starter Data'}
                    </span>
                    {resetState === 'done' ? (
                      <Check className="h-4 w-4 text-gain" strokeWidth={2.25} />
                    ) : (
                      <RotateCcw
                        className={`h-4 w-4 ${
                          resetState === 'confirm' ? 'text-porc-accent' : 'text-porc-muted'
                        }`}
                        strokeWidth={1.75}
                      />
                    )}
                  </button>
                )}
              </div>
            </div>

            <input
              id="vlt-import-backup"
              name="vlt-import-backup"
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelected}
              className="hidden"
              aria-hidden="true"
            />
          </div>

          {importError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-porc-surface px-3.5 py-2.5 text-xs font-medium text-loss"
            >
              {importError}
            </div>
          )}

          {pendingBackup && (
            <div className="rounded-2xl border border-porc-line bg-porc-surface p-3.5">
              <p className="text-xs font-semibold text-porc-ink">
                This will replace current local data
              </p>
              <p className="num mt-1 text-[11px] font-medium text-porc-muted">
                {pendingBackup.accounts.length} accounts · {pendingBackup.transactions.length}{' '}
                transactions · {pendingBackup.recurring_rules.length} rules
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingBackup(null)}
                  className="h-9 flex-1 rounded-xl border border-porc-line bg-porc-inset text-xs font-semibold text-porc-muted outline-none hover:text-porc-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="h-9 flex-1 rounded-xl bg-porc-accent text-xs font-semibold text-white outline-none hover:opacity-90"
                >
                  Confirm Restore
                </button>
              </div>
            </div>
          )}
        </div>

        <footer className="pt-2 text-center md:col-span-2">
          <BrandMark className="text-xs" inkClass="text-porc-ink" />
          <span className="num ml-2 text-[11px] text-porc-muted">v1.0.0</span>
        </footer>
      </div>

      <CloudAuthModal open={cloudAuthOpen} onClose={() => setCloudAuthOpen(false)} />
    </SplitLayout>
  );
}
