import { useCallback, useEffect, useState } from 'react';

export const TABS = ['home', 'ledger', 'budget', 'settings'];

function parseTab() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0].toLowerCase();
  return TABS.includes(raw) ? raw : 'home';
}

export function useHashRoute() {
  const [tab, setTab] = useState(parseTab);

  useEffect(() => {
    const onHashChange = () => setTab(parseTab());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextTab) => {
    const target = TABS.includes(nextTab) ? nextTab : 'home';
    window.location.hash = `/${target}`;
  }, []);

  return { tab, navigate };
}
