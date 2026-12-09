import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ApiError, createGrocery, deleteGrocery, listGroceries, type GroceryItem } from './api';

const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = () => ({ name: '', brand: '', store: '', purchaseDate: today(), upc: '', quantity: '1', lotCode: '', expirationDate: '' });
type FormState = ReturnType<typeof emptyForm>;

type FieldProps = {
  label: string;
  name: keyof FormState;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  type?: string;
};

function Field({ label, name, value, onChange, error, type = 'text' }: FieldProps) {
  const id = `field-${name}`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <p id={`${id}-error`} className="error">{error}</p>}
    </div>
  );
}

export default function InventoryPage() {
  const [items, setItems] = useState<GroceryItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Load the list whenever the search text changes (debounced) or after an add/delete.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await listGroceries(query);
        if (!cancelled) {
          setItems(data);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError('Could not load your groceries.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, refresh]);

  const setField = (field: keyof FormState) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setSubmitError(null);
    try {
      await createGrocery({ ...form, quantity: Number(form.quantity) });
      setForm(emptyForm());
      setRefresh((n) => n + 1);
    } catch (err) {
      if (err instanceof ApiError && err.issues.length > 0) {
        setFieldErrors(Object.fromEntries(err.issues.map((i) => [i.path, i.message])));
      } else {
        setSubmitError('Could not save the item. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: GroceryItem) {
    try {
      await deleteGrocery(item.id);
      setRefresh((n) => n + 1);
    } catch {
      setLoadError('Could not delete the item.');
    }
  }

  return (
    <>
      <section aria-labelledby="add-heading">
        <h2 id="add-heading">Add a purchase</h2>
        {/* noValidate: let the API's validation messages show, so the UI and API rules can't drift apart */}
        <form onSubmit={handleSubmit} noValidate>
          <fieldset disabled={saving}>
            <Field label="Product name" name="name" value={form.name} onChange={setField('name')} error={fieldErrors.name} />
            <Field label="Brand" name="brand" value={form.brand} onChange={setField('brand')} error={fieldErrors.brand} />
            <Field label="Store" name="store" value={form.store} onChange={setField('store')} error={fieldErrors.store} />
            <Field label="Purchase date" name="purchaseDate" type="date" value={form.purchaseDate} onChange={setField('purchaseDate')} error={fieldErrors.purchaseDate} />
            <Field label="UPC" name="upc" value={form.upc} onChange={setField('upc')} error={fieldErrors.upc} />
            <Field label="Lot code" name="lotCode" value={form.lotCode} onChange={setField('lotCode')} error={fieldErrors.lotCode} />
            <Field label="Best-by date" name="expirationDate" type="date" value={form.expirationDate} onChange={setField('expirationDate')} error={fieldErrors.expirationDate} />
            <Field label="Quantity" name="quantity" type="number" value={form.quantity} onChange={setField('quantity')} error={fieldErrors.quantity} />
            {submitError && <p role="alert" className="error">{submitError}</p>}
            <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add item'}</button>
          </fieldset>
        </form>
      </section>

      <section aria-labelledby="list-heading">
        <h2 id="list-heading">Your groceries</h2>
        <div className="field">
          <label htmlFor="search">Search groceries</label>
          <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {loadError && <p role="alert" className="error">{loadError}</p>}
        {loading && <p role="status">Loading…</p>}
        {!loading && !loadError && items.length === 0 && (
          <p>{query ? 'No items match your search.' : 'No groceries yet. Add your first purchase above.'}</p>
        )}

        <ul aria-label="Groceries">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.name}</strong>
                {item.brand && <span> · {item.brand}</span>}
              </div>
              <div className="meta">
                {item.store} · bought {item.purchaseDate.slice(0, 10)} · qty {item.quantity}
              </div>
                {(item.lotCode || item.expirationDate) && (
                  <div className="meta">
                    {item.lotCode && <span>Lot {item.lotCode}</span>}
                    {item.lotCode && item.expirationDate && ' | '}
                    {item.expirationDate && <span>Best by {item.expirationDate.slice(0, 10)}</span>}
                </div>
              )}
              <button type="button" onClick={() => handleDelete(item)} aria-label={`Delete ${item.name}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}