import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../seller-pages/components/Icon';
import { ordersApi, workspaceApiPath } from '../../api/auth';
import OrderItemThumb from './OrderItemThumb';
import './OrderCaseWorkspace.css';

const CASE_VIEWS = [
  { key: 'register', label: 'Case register' },
  { key: 'disputes', label: 'Disputes' },
];
const STATUSES = ['requested', 'approved', 'rejected', 'refunded', 'disputed'];
const STATUS_STYLES = {
  requested: 'pending',
  approved: 'complete',
  rejected: 'cancelled',
  refunded: 'complete',
  disputed: 'cancelled',
};
const CUSTOMER_REQUEST_STATUSES = {
  requested: 'Processing',
  approved: 'Processing',
  disputed: 'Under review',
  rejected: 'Rejected',
  refunded: 'Refunded',
  unpaid: 'Awaiting payment',
  ineligible: 'Ineligible',
};
const ACTION_LABELS = { respond: 'Post seller response', dispute: 'Open dispute' };
const PAGE_SIZE = 10;
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

const title = value => value.charAt(0).toUpperCase() + value.slice(1);
const caseNumber = id => 'M10-' + String(id).padStart(4, '0');
const caseStatus = entry => entry.complaint && !entry.resolution ? 'disputed' : entry.status;
const money = value => value == null ? 'Pending' : peso.format(value);

async function resolutionRequest(route, { id, form, token, signal } = {}) {
  const query = new URLSearchParams({ route });
  if (id != null) query.set('id', id);
  const response = await fetch(workspaceApiPath('/resolution/api.php') + '?' + query, {
    method: form ? 'POST' : 'GET',
    headers: form ? { 'X-CSRF-Token': token } : undefined,
    body: form,
    signal,
  });
  const data = await response.json().catch(() => undefined);
  if (!response.ok || data === undefined) {
    const error = new Error(data?.error || 'Could not load the Resolution Desk. Try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function exportCases(rows, view) {
  const columns = ['Case', 'Order', 'Product', 'Customer', 'Store', 'Type', 'Reason', 'Refund amount', 'Status', 'Requested at'];
  const records = rows.map(entry => [
    caseNumber(entry.id), entry.order_no, entry.product_name, entry.customer, entry.store,
    entry.kind, entry.reason, entry.refund_amount, caseStatus(entry), entry.requested_at,
  ]);
  const quote = value => {
    const cell = String(value ?? '');
    const safe = /^[\s]*[=+\-@]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = [columns, ...records].map(row => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const download = document.createElement('a');
  download.href = url;
  download.download = 'mithi-module10-' + (view === 'register' ? 'all' : view) + '-report.csv';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function StatusBadge({ entry }) {
  const status = caseStatus(entry);
  return <span className={`pill ${STATUS_STYLES[status] || 'pending'}`} data-status={status}>{title(status)}</span>;
}

function CaseDetails({ entry }) {
  const fields = [
    ['Order', entry.order_no],
    ['Purchased item', entry.product_name || 'Order-level request'],
    ['Customer', entry.customer || 'Unavailable'],
    ['Store', entry.store || 'Unavailable'],
    ['Reason', entry.reason],
    ['Refund amount', money(entry.refund_amount)],
    ['Submitted', entry.requested_at],
  ];
  if (entry.payment_method) {
    fields.push(['Original payment', [entry.payment_method, money(entry.payment_amount), entry.payment_status].join(' · ')]);
  }
  if (entry.external_reference) fields.push(['Payout reference', entry.external_reference]);

  return (
    <>
      <p className="case-detail-type">{title(entry.kind)} request <StatusBadge entry={entry} /></p>
      <dl className="case-desk__facts">
        {fields.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {entry.description && <p className="case-desk__note">{entry.description}</p>}
      {entry.evidence.map((photo, index) => (
        <details key={photo}>
          <summary>View evidence {index + 1}</summary>
          <img
            src={workspaceApiPath('/resolution/api.php') + '?' + new URLSearchParams({ route: 'photo', id: entry.id, photo })}
            alt={'Evidence ' + (index + 1) + ' for ' + caseNumber(entry.id)}
            loading="lazy"
          />
        </details>
      ))}
      {entry.complaint && (
        <section>
          <h3>Dispute record</h3>
          <p className="case-desk__note">{entry.complaint}</p>
          <small>{entry.resolution || 'Awaiting support review'}</small>
        </section>
      )}
      <section>
        <h3>Case history</h3>
        {entry.history.length === 0 ? <p>No history has been recorded for this case.</p> : (
          <ol className="case-desk__history">
            {entry.history.map((event, index) => (
              <li key={index}>
                <strong>{event.event}</strong>
                <small>{event.name} · {event.created_at}</small>
                <p className="case-desk__note">{event.note}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

function FileRequestForm({ item, reasons, onSubmit, saving, error }) {
  return (
    <form id={'return-form-' + item.id} className="case-request-form" onSubmit={onSubmit}>
      <h3>File a request</h3>
      <input type="hidden" name="item" value={item.id} />
      <input type="hidden" name="kind" value="return" />
      <label>Reason
        <select name="reason" required>{reasons.map(reason => <option key={reason}>{reason}</option>)}</select>
      </label>
      <label>What happened?<textarea name="note" maxLength={1000} required /></label>
      <label>Product evidence (required)
        <input type="file" name="evidence" accept="image/jpeg,image/png" required />
        <small>JPEG or PNG, up to 2 MB</small>
      </label>
      {error && <p className="case-desk__error" role="alert">{error}</p>}
      <button type="submit" className="case-desk__primary" disabled={saving}>
        {saving ? 'Submitting…' : 'Submit request'}
      </button>
    </form>
  );
}

function CaseDialog({ selection, token, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const headingId = useId();
  const [entry, setEntry] = useState(null);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    resolutionRequest('detail', { id: selection, signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setEntry(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [revision, selection]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await resolutionRequest('action', {
        id: selection,
        form: new FormData(event.currentTarget),
        token,
      });
      onSaved();
      setEntry(null);
      setRevision(previous => previous + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const singleAction = entry?.actions.length === 1 ? entry.actions[0] : null;
  const submitLabel = singleAction ? ACTION_LABELS[singleAction] || title(singleAction) : 'Save update';

  return (
    <dialog
      className="case-desk__dialog"
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={onClose}
      onCancel={event => { if (saving) event.preventDefault(); }}
    >
      <div className="case-desk__bar">
        <h2 id={headingId}>{caseNumber(selection)}</h2>
        <button type="button" className="btn-outline" onClick={() => dialogRef.current.close()} disabled={saving}>Close</button>
      </div>
      {!entry && !error && <p role="status">Loading case details…</p>}
      {entry && <CaseDetails entry={entry} />}
      {entry?.actions.length > 0 && (
        <form onSubmit={handleSubmit}>
          <h3>Update case</h3>
          {singleAction ? (
            <input type="hidden" name="action" value={singleAction} />
          ) : (
            <label>Action
              <select name="action" className="control">
                {entry.actions.map(action => <option key={action} value={action}>{ACTION_LABELS[action] || title(action)}</option>)}
              </select>
            </label>
          )}
          <label>Decision or response<textarea name="note" className="control" maxLength={1000} required /></label>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>
        </form>
      )}
      {error && <p className="case-desk__error" role="alert">{error}</p>}
    </dialog>
  );
}

function ResolutionDesk({ view, order, onClearOrder }) {
  const headingId = useId();
  const [overview, setOverview] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([resolutionRequest('session', options), resolutionRequest('overview', options)])
      .then(([session, data]) => {
        if (!controller.signal.aborted) setOverview({ ...data, ...session });
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setOverview(null);
          setError(err);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  function reload() {
    setLoading(true);
    setError(null);
    setRevision(previous => previous + 1);
  }

  const cases = overview?.cases || [];
  const term = search.trim().toLowerCase();
  const rows = cases.filter(entry => {
    if (order && entry.order_no !== order) return false;
    if (view.key === 'disputes' && !entry.complaint) return false;
    if (status && caseStatus(entry) !== status) return false;
    return [caseNumber(entry.id), entry.order_no, entry.product_name, entry.customer, entry.store, entry.reason]
      .join(' ').toLowerCase().includes(term);
  });
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const offset = currentPage * PAGE_SIZE;
  const end = Math.min(offset + PAGE_SIZE, rows.length);

  return (
    <>
      {overview && (
        <dl className="stats-grid" aria-label="Case summary">
          {[
            ['Total cases', cases.length, 'receipt-text'],
            ['Awaiting review', cases.filter(entry => caseStatus(entry) === 'requested').length, 'circle'],
            ['Open disputes', cases.filter(entry => caseStatus(entry) === 'disputed').length, 'triangle-alert'],
            ['Awaiting payout', cases.filter(entry => entry.status === 'approved').length, 'wallet'],
          ].map(([label, count, icon]) => (
            <div className="panel p-4" key={label}>
              <dt className="stat-head">
                <span className="stat-icon"><Icon name={icon} /></span>
                <span className="stat-label">{label}</span>
              </dt>
              <dd className="stat-value">{count}</dd>
            </div>
          ))}
        </dl>
      )}

      <section className="panel cases-panel" aria-labelledby={headingId}>
        <h2 id={headingId} className="sr-only">{view.label}</h2>
        {order && (
          <div className="case-order-filter">
            <p>Order <strong>{order}</strong></p>
            <button type="button" className="btn-outline" onClick={onClearOrder}>View cases for all orders</button>
          </div>
        )}
        {loading && <p className="panel-desc" role="status">Loading cases…</p>}
        {error && (
          <div className="case-desk__error" role="alert">
            <p>{error.message}</p>
            {error.status === 401
              ? <Link to="/seller/login">Sign in</Link>
              : <button type="button" className="btn-outline" onClick={reload}>Try again</button>}
          </div>
        )}
        {overview && (
          <>
            <div className="toolbar cases-toolbar">
              <label className="search-box">
                <Icon name="search" />
                <span className="sr-only">Search cases</span>
                <input type="search" placeholder="Search cases or orders" value={search}
                  onChange={event => { setSearch(event.target.value); setPage(0); }} />
              </label>
              <div className="cases-controls">
                <label className="select-wrap">
                  <span className="sr-only">Filter by status</span>
                  <select className="control" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
                    <option value="">All statuses</option>
                    {STATUSES.map(value => <option key={value} value={value}>{title(value)}</option>)}
                  </select>
                  <Icon name="chevron-down" />
                </label>
                <button type="button" className="btn-outline" onClick={() => exportCases(rows, view.key)} disabled={!rows.length}>Export report</button>
                <button type="button" className="btn-outline" onClick={reload} disabled={loading}>Refresh</button>
              </div>
            </div>
            <div className="table-scroll mt-20" role="region" aria-labelledby={headingId} tabIndex={0}>
              <table className="data-table compact min-640" aria-labelledby={headingId}>
                <thead><tr>
                  <th scope="col">Case / order</th><th scope="col">Item</th><th scope="col">Request</th>
                  <th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Details</th>
                </tr></thead>
                <tbody>
                  {rows.slice(offset, end).map(entry => (
                    <tr key={entry.id}>
                      <td><strong>{caseNumber(entry.id)}</strong><small>{entry.order_no}</small></td>
                      <td>{entry.product_name || 'Order-level case'}<small>{entry.customer}</small></td>
                      <td>{title(entry.kind)}</td>
                      <td>{money(entry.refund_amount)}</td>
                      <td><StatusBadge entry={entry} /></td>
                      <td><button type="button" className="edit-btn" onClick={() => setSelection(entry.id)} aria-label={'View ' + caseNumber(entry.id)}>View</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <p className="table-empty">No matching cases.</p>}
            </div>
            <div className="cases-table-footer">
              <p aria-live="polite">{rows.length ? `${offset + 1}–${end} of ${rows.length} cases` : '0 cases'}</p>
              {rows.length > PAGE_SIZE && (
                <div className="cases-controls">
                  <button type="button" className="btn-outline" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0}>Previous</button>
                  <button type="button" className="btn-outline" onClick={() => setPage(currentPage + 1)} disabled={end >= rows.length}>Next</button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {selection !== null && overview && (
        <CaseDialog
          key={selection}
          selection={selection}
          token={overview.token}
          onClose={() => setSelection(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}

export default function OrderCaseWorkspace() {
  const [params, setParams] = useSearchParams();
  const currentView = CASE_VIEWS.find(view => view.key === params.get('caseView')) ?? CASE_VIEWS[0];
  const order = params.get('order') || '';

  function updateView(view, clearOrder = false) {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set('caseView', view);
      if (clearOrder) next.delete('order');
      return next;
    });
  }

  return (
    <div className="order-case-workspace seller-cases">
      <div className="filter-tabs" role="group" aria-label="Case views">
        {CASE_VIEWS.map(view => (
          <button type="button" className="filter-tab" key={view.key} aria-pressed={currentView.key === view.key} onClick={() => updateView(view.key)}>
            {view.label}
          </button>
        ))}
      </div>
      <ResolutionDesk
        key={currentView.key + ':' + order}
        view={currentView}
        order={order}
        onClearOrder={() => updateView(currentView.key, true)}
      />
    </div>
  );
}

export function OrderReturnRequest() {
  const [overview, setOverview] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [reference, setReference] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([resolutionRequest('session', options), resolutionRequest('overview', options), ordersApi.list()])
      .then(([session, details, purchases]) => {
        if (controller.signal.aborted) return;
        if (!purchases.success) throw new Error(purchases.message || 'Could not load completed orders.');
        setOverview({
          token: session.token,
          items: details.items,
          cases: details.cases,
          reasons: details.reasons,
          orders: purchases.data,
          nextOffset: purchases.next_offset,
        });
      })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error); });
    return () => controller.abort();
  }, [attempt]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setSubmitError('');
    setReference(null);
    try {
      const result = await resolutionRequest('submit', { form: data, token: overview.token });
      setOverview(current => ({
        ...current,
        items: current.items.filter(item => String(item.id) !== data.get('item')),
        cases: [{ order_item_id: selectedItem, status: 'requested' }, ...current.cases],
      }));
      setSelectedItem(null);
      setReference({ id: result.id, item: selectedItem });
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function loadMoreOrders() {
    setLoadingMore(true);
    setMoreError('');
    try {
      const result = await ordersApi.list(overview.nextOffset);
      if (!result.success) throw new Error(result.message || 'Could not load more orders.');
      setOverview(current => {
        const orders = new Map(current.orders.map(order => [order.id, order]));
        for (const order of result.data) orders.set(order.id, order);
        return { ...current, orders: [...orders.values()], nextOffset: result.next_offset };
      });
    } catch (error) {
      setMoreError(error.message);
    } finally {
      setLoadingMore(false);
    }
  }

  const eligibleItems = new Set((overview?.items || []).map(item => String(item.id)));
  const itemRequests = new Map();
  const orderRequests = new Map();
  for (const entry of overview?.cases || []) {
    const requests = entry.order_item_id == null ? orderRequests : itemRequests;
    const key = String(entry.order_item_id ?? entry.order_id);
    // The overview is newest first. Keep the latest request for each item or order.
    if (!requests.has(key)) requests.set(key, caseStatus(entry));
  }

  return (
    <section className="order-case-workspace case-desk account-return-request" aria-labelledby="return-request-title">
      <h1 id="return-request-title">Completed orders</h1>
      {!overview && !loadError && <p role="status">Loading completed orders…</p>}
      {loadError && (
        <div className="case-desk__error" role="alert">
          <p>{loadError.message}</p>
          {loadError.status === 401 ? <Link to="/login">Sign in</Link> : (
            <button type="button" onClick={() => { setLoadError(null); setAttempt(previous => previous + 1); }}>Try again</button>
          )}
        </div>
      )}
      {overview && !overview.orders.length && <p>Your completed orders will appear here after delivery.</p>}
      {overview?.orders.map(order => (
        <article key={order.id} className="case-request-order">
          <h2>Order {order.order_no}</h2>
          <ul className="case-request-items">
            {order.items.map(item => {
              const open = selectedItem === item.id;
              const requestStatus = itemRequests.get(String(item.id)) ?? orderRequests.get(String(order.id));
              const status = requestStatus ?? (order.payment_status === 'paid' ? 'ineligible' : order.payment_status);
              return (
                <li key={item.id}>
                  <div className="case-request-item">
                    <div className="case-request-thumb"><OrderItemThumb item={item} /></div>
                    <div className="case-request-item-info">
                      <strong>{item.name}</strong>
                      <small>{[item.size, item.color, 'Qty ' + item.quantity].filter(Boolean).join(' · ')}</small>
                    </div>
                    {eligibleItems.has(String(item.id)) ? (
                      <button
                        type="button"
                        aria-label={(open ? 'Cancel request for ' : 'File a request for ') + item.name}
                        aria-expanded={open}
                        aria-controls={open ? 'return-form-' + item.id : undefined}
                        disabled={saving}
                        onClick={() => { setSubmitError(''); setSelectedItem(open ? null : item.id); }}
                      >
                        {open ? 'Cancel' : 'File a request'}
                      </button>
                    ) : (
                      <small className="case-request-status" data-status={status}>
                        {CUSTOMER_REQUEST_STATUSES[status] || CUSTOMER_REQUEST_STATUSES.ineligible}
                      </small>
                    )}
                  </div>
                  {open && (
                    <FileRequestForm item={item} reasons={overview.reasons} onSubmit={handleSubmit} saving={saving} error={submitError} />
                  )}
                  {reference?.item === item.id && (
                    <p className="case-request-confirmation" role="status">
                      Request {caseNumber(reference.id)} submitted. <Link to="/notifications">View notifications</Link>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </article>
      ))}
      {overview?.nextOffset != null && (
        <button type="button" className="case-request-more" onClick={loadMoreOrders} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load more orders'}
        </button>
      )}
      {moreError && <p className="case-desk__error" role="alert">{moreError}</p>}
    </section>
  );
}
