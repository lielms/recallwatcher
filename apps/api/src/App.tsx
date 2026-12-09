import { useEffect, useState } from 'react';
import InventoryPage from './InventoryPage';
import AlertsPage from '../../web/src/AlertsPage';

type View = 'inventory' | 'alerts';

// The view comes from the URL hash, so ?as=<email> is untouched and reloads keep the view.
const readView = (): View => (window.location.hash === '#alerts' ? 'alerts' : 'inventory');

// App shell: title, navigation, and the current page.
export default function App() {
  const [view, setView] = useState<View>(readView);

  useEffect(() => {
    const onHashChange = () => setView(readView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <main>
      <h1>RecallWatcher</h1>
      <nav aria-label="Main">
        <a href="#inventory" aria-current={view === 'inventory' ? 'page' : undefined}>Inventory</a>
        <a href="#alerts" aria-current={view === 'alerts' ? 'page' : undefined}>Recall alerts</a>
      </nav>
      {view === 'inventory' ? <InventoryPage /> : <AlertsPage />}
    </main>
  );
}