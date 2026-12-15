import { useEffect, useState } from 'react';
import { listAlerts, refreshAlerts, type AlertTier, type RecallAlert } from './api';

// Badge text for each tier.
const TIER_LABEL: Record<AlertTier, string> = {
  CONFIRMED: 'Confirmed match',
  POSSIBLE: 'Possible match',
  UNLIKELY: 'Unlikely (bought after the recall)',
  SAME_PRODUCT_LOT_UNLISTED: 'Same product, lot not listed',
};

const SOURCE_LABEL = { FDA: 'FDA', FSIS: 'USDA FSIS' } as const;

const MAX_SHOWN = 10;

// One labelled list of values to look for, shortened when the recall lists many.
function CheckList({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) return null;
  const shown = values.slice(0, MAX_SHOWN);
  const hidden = values.length - shown.length;
  return (
    <>
      <p>
        <strong>{label}</strong>
      </p>
      <ul aria-label={label}>
        {shown.map((v) => (
          <li key={v}>{v}</li>
        ))}
      </ul>
      {hidden > 0 && <p>and {hidden} more. See the recall notice for the full list.</p>}
    </>
  );
}

// Tells the user what to compare on their package: the recall's UPCs, lot codes and best-by dates.
function WhatToCheck({ recall }: { recall: RecallAlert['recall'] }) {
  const dates = recall.bestByDates.map((d) => d.slice(0, 10));
  const hasAny = recall.upcs.length + recall.lotCodes.length + dates.length > 0;
  return (
    <>
      <h4>What to check on your package</h4>
      {hasAny ? (
        <>
          <CheckList label="UPCs to look for" values={recall.upcs} />
          <CheckList label="Lot codes to look for" values={recall.lotCodes} />
          <CheckList label="Best-by dates to look for" values={dates} />
        </>
      ) : (
        <p>
          This recall doesn't list lot codes, dates or UPCs. Compare the product name, brand and size on your
          package with the recall notice.
        </p>
      )}
    </>
  );
}

// One alert: tier badge, recall details, and the matcher's reasons.
function AlertCard({ alert }: { alert: RecallAlert }) {
  const titleId = `alert-${alert.id}-title`;
  const { item, recall } = alert;
  return (
    <li>
      <article aria-labelledby={titleId}>
        <p>
          <span className={`badge badge-${alert.tier}`}>{TIER_LABEL[alert.tier]}</span>
        </p>
        <h3 id={titleId}>{item.name}</h3>
        {item.brand && <p>Brand: {item.brand}</p>}
        <p>Recalled product: {recall.productDescription}</p>
        <p>Reason for recall: {recall.reason}</p>
        {recall.classification && <p>Classification: {recall.classification}</p>}
        <p>
          {SOURCE_LABEL[recall.source]}, announced {recall.announcedAt.slice(0, 10)}
        </p>
        {recall.sourceUrl && (
          <p>
            <a href={recall.sourceUrl} target="_blank" rel="noopener noreferrer">
              View recall notice
            </a>
          </p>
        )}
        <h4>Why this matched</h4>
        <ul aria-label="Why this matched">
          {alert.reasons.map((r, i) => (
            <li key={`${r.code}-${i}`}>{r.detail}</li>
          ))}
        </ul>
        <WhatToCheck recall={recall} />
      </article>
    </li>
  );
}

// Lists the user's recall alerts and lets them re-run matching on demand.
export default function AlertsPage() {
  const [alerts, setAlerts] = useState<RecallAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Load existing alerts when the page opens.
  useEffect(() => {
    let cancelled = false;
    listAlerts()
      .then((data) => {
        if (!cancelled) {
          setAlerts(data);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your alerts.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-runs matching on the server, then reloads the list.
  async function handleCheck() {
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      await refreshAlerts();
      setAlerts(await listAlerts());
      setNotice('Recall check complete.');
    } catch {
      setError('Could not check for recalls. Please try again.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <section aria-labelledby="alerts-heading">
      <h2 id="alerts-heading">Recall alerts</h2>
      <button type="button" onClick={handleCheck} disabled={checking}>
        {checking ? 'Checking...' : 'Check for recalls'}
      </button>

      {error && <p role="alert" className="error">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {loading && <p role="status">Loading alerts...</p>}
      {!loading && !error && alerts.length === 0 && <p>No recalls match your items.</p>}

      <ul aria-label="Recall alerts">
        {alerts.map((a) => (
          <AlertCard key={a.id} alert={a} />
        ))}
      </ul>
    </section>
  );
}