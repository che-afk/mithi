import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../seller-pages/components/Icon';
import { ordersApi, workspaceApiPath } from '../../api/auth';
import { PurchaseItem, PurchaseStore } from './PurchaseCard';
import { formatPurchaseDate, purchaseMoney } from './purchaseFormat';
import { formatPaidBy, formatPaymentMethod } from './paymentMethod';
import './OrderCaseWorkspace.css';

const CASE_VIEWS = [
  { key: 'register', label: 'Case register' },
  { key: 'disputes', label: 'Disputes' },
];
const STATUS_LABELS = {
  requested: 'Requested',
  under_review: 'Under review',
  pending_admin_approval: 'Pending Administrator approval',
  auto_approved: 'Automatically approved',
  approved: 'Approved',
  processing: 'Payout processing',
  failed: 'Payout failed',
  rejected: 'Rejected',
  refunded: 'Refunded',
  disputed: 'Disputed',
};
const STATUSES = Object.keys(STATUS_LABELS);
const STATUS_STYLES = {
  requested: 'pending', under_review: 'pending', pending_admin_approval: 'pending',
  auto_approved: 'complete', approved: 'complete', processing: 'pending', failed: 'cancelled',
  rejected: 'cancelled', refunded: 'complete', disputed: 'cancelled',
};
const CUSTOMER_REQUEST_STATUSES = {
  ...STATUS_LABELS,
  requested: 'Request received',
  disputed: 'Dispute under review',
  rejected: 'Request declined',
  unpaid: 'Awaiting payment',
  ineligible: 'Ineligible',
};
const ACTION_LABELS = { respond: 'Post seller response', dispute: 'Open dispute' };
const PAGE_SIZE = 10;
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

const title = value => value.charAt(0).toUpperCase() + value.slice(1);
const caseNumber = id => 'M10-' + String(id).padStart(4, '0');
const caseStatus = entry => entry.workflow_status || entry.status;
const money = value => value == null ? 'Pending' : peso.format(value);
const refundDeadlineFormat = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
});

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
    entry.kind, entry.reason, entry.refund_amount, STATUS_LABELS[caseStatus(entry)] || caseStatus(entry), entry.requested_at,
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
  return <span className={`pill ${STATUS_STYLES[status] || 'pending'}`} data-status={status}>{STATUS_LABELS[status] || title(status)}</span>;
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
    fields.push(['Original payment', [formatPaymentMethod(entry.payment_method), money(entry.payment_amount), entry.payment_status].join(' · ')]);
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
      <CaseActivity entry={entry} />
    </>
  );
}

function CaseActivity({ entry }) {
  return (
    <>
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

function CustomerCaseDetails({ entry }) {
  const [copyFeedback, setCopyFeedback] = useState('');
  const status = caseStatus(entry);
  const requestId = caseNumber(entry.id);
  const approval = entry.history.find(event => ['Request approved', 'Automatically approved'].includes(event.event));
  const payout = entry.history.find(event => event.event === 'Refund recorded');
  const timestamps = [
    ['Requested', entry.requested_at],
    ['Approved', approval?.created_at],
    ['Refund processed', entry.refund_processed_at || payout?.created_at || (status === 'refunded' ? entry.resolved_at : null)],
    ['Closed', status === 'rejected' ? entry.resolved_at : null],
  ].filter(([, value]) => value);

  async function copyRequestId() {
    try {
      await navigator.clipboard.writeText(requestId);
      setCopyFeedback('Request ID copied.');
    } catch {
      setCopyFeedback('Select the request ID to copy it.');
    }
  }

  return (
    <>
      <div className="purchase-case-lead">
        <RequestStatus request={entry} />
        {status === 'rejected' && entry.actions.includes('dispute') && <p>You can open a dispute below.</p>}
        {status === 'refunded' && entry.refund_amount != null && <p>{purchaseMoney(entry.refund_amount)} refunded</p>}
      </div>
      <PurchaseStore name={entry.store || 'Marketplace order'} />
      <PurchaseItem item={requestItem(entry)} />
      <dl className="purchase-case-receipt">
        <div><dt>Order</dt><dd>{entry.order_no}</dd></div>
        <div><dt>Request type</dt><dd>{entry.kind === 'refund' ? 'Refund only' : 'Return and refund'}</dd></div>
        {entry.refund_amount != null && <div><dt>{requestAmountLabel(status)}</dt><dd>{purchaseMoney(entry.refund_amount)}</dd></div>}
        <div><dt>Paid by</dt><dd>{formatPaidBy(entry.payment_method)}</dd></div>
        <div><dt>Reason</dt><dd>{entry.reason}</dd></div>
        {timestamps.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{formatPurchaseDate(value)}</dd></div>
        ))}
        {entry.external_reference && <div><dt>Payout reference</dt><dd>{entry.external_reference}</dd></div>}
        <div><dt>Request ID</dt><dd>{requestId}<button type="button" onClick={copyRequestId}>Copy</button></dd></div>
      </dl>
      {copyFeedback && <p role="status">{copyFeedback}</p>}
      {entry.description && <p className="case-desk__note">{entry.description}</p>}
      <CaseActivity entry={entry} />
      <nav className="purchase-support" aria-label="Return and refund support">
        <Link to="/terms#return">Return and refund policy</Link>
        <Link to="/notifications">Notifications</Link>
      </nav>
    </>
  );
}

function requestItem(request) {
  return {
    name: request.product_name || 'Order-level request',
    image: request.product_image,
    size: request.size,
    color: request.color,
    quantity: request.quantity,
    subtotal: request.item_subtotal,
  };
}

function requestAmountLabel(status) {
  if (status === 'refunded') return 'Refund amount';
  if (['approved', 'auto_approved', 'processing', 'failed'].includes(status)) return 'Approved refund';
  return 'Requested refund';
}

function RequestStatus({ request }) {
  const status = caseStatus(request);
  return <span className="purchase-status" data-status={status}>{CUSTOMER_REQUEST_STATUSES[status] || title(status)}</span>;
}

function RequestCard({ request, onOpen }) {
  const status = caseStatus(request);
  return (
    <article className="purchase-card">
      <header className="purchase-card__header">
        <div>
          <h3><PurchaseStore name={request.store || 'Marketplace order'} /></h3>
          <p>{caseNumber(request.id)}{request.order_no && ' · Order ' + request.order_no}</p>
        </div>
        <RequestStatus request={request} />
      </header>
      <div className="purchase-card__items">
        <div className="purchase-card__line"><PurchaseItem item={requestItem(request)} /></div>
      </div>
      <div className="purchase-card__summary">
        {request.refund_amount != null && (
          <dl className="purchase-card__totals">
            <div><dt>{requestAmountLabel(status)}</dt><dd>{purchaseMoney(request.refund_amount)}</dd></div>
          </dl>
        )}
        <button type="button" className="purchase-button" aria-label={'View details for ' + caseNumber(request.id)}
          onClick={() => onOpen(request.id)}>View details</button>
      </div>
    </article>
  );
}

function FileRequestForm({ item, reasons, standardReason, eligibility, onSubmit, saving, error }) {
  const [reason, setReason] = useState('');
  const [requestKey] = useState(() => crypto.randomUUID());
  const standardBlocker = eligibility.standard_request_blocker;

  return (
    <form id={'return-form-' + item.id} className="case-request-form" onSubmit={onSubmit}>
      <h3>File a request</h3>
      <input type="hidden" name="item" value={item.id} />
      <input type="hidden" name="submission_key" value={requestKey} />
      <label>Request type
        <select name="kind" required defaultValue="">
          <option value="" disabled>Select a request type</option>
          <option value="return">Return and refund</option>
          <option value="refund">Refund only</option>
        </select>
        <small>Refund-only requests can be approved automatically when they meet the Administrator’s limit and eligibility rules.</small>
      </label>
      <label>Reason
        <select name="reason" value={reason} onChange={event => setReason(event.target.value)} required>
          <option value="" disabled>Select a reason</option>
          {reasons.map(value => (
            <option key={value} value={value} disabled={value === standardReason && Boolean(standardBlocker)}>
              {value === standardReason ? 'Other order issue' : value}
            </option>
          ))}
        </select>
      </label>
      {standardBlocker && <small>{standardBlocker} You can still report a product issue.</small>}
      {reason === standardReason && (
        <label className="case-request-conditions">
          <input type="checkbox" name="standard_conditions" value="1" required />
          <span>
            I confirm that the item is unused, unwashed and undamaged, with its original packaging, tags, manuals,
            accessories and freebies where applicable. The item and reason meet the <Link to="/terms#return">standard return conditions</Link>.
          </span>
        </label>
      )}
      <label>Requested refund (PHP)
        <input type="number" name="requested_amount" min="0.01" step="0.01"
          max={eligibility.refundable_amount} defaultValue={eligibility.refundable_amount} required />
        <small>Remaining paid item value {purchaseMoney(eligibility.refundable_amount)}</small>
      </label>
      <label>Item condition
        <select name="condition" required defaultValue="">
          <option value="" disabled>Select a condition</option>
          <option value="as_received">In the condition it arrived in</option>
          <option value="changed">Used or changed after delivery</option>
        </select>
      </label>
      <label>What happened?<textarea name="note" maxLength={1000} required /></label>
      <label>Product evidence (required)
        <input type="file" name="evidence" accept="image/jpeg,image/png" required />
        <small>Photo or screenshot of the item, delivery, or issue. JPEG or PNG, up to 2 MB.</small>
      </label>
      <label>Packaging evidence
        <input type="file" name="packaging_evidence" accept="image/jpeg,image/png" />
        <small>Include a separate packaging photo for fragile items. JPEG or PNG, up to 2 MB.</small>
      </label>
      {error && <p className="case-desk__error" role="alert">{error}</p>}
      <button type="submit" className="case-desk__primary" disabled={saving}>
        {saving ? 'Submitting…' : 'Submit request'}
      </button>
    </form>
  );
}

function CaseDialog({ selection, token, onClose, onSaved, customer = false }) {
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
        <h2 id={headingId}>{customer ? 'Return / refund details' : caseNumber(selection)}</h2>
        <button type="button" className="btn-outline" onClick={() => dialogRef.current.close()} disabled={saving}>Close</button>
      </div>
      {!entry && !error && <p role="status">Loading case details…</p>}
      {entry && (customer ? <CustomerCaseDetails entry={entry} /> : <CaseDetails entry={entry} />)}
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
      <label>Packaging evidence
        <input type="file" name="packaging_evidence" accept="image/jpeg,image/png" />
        <small>Include a separate packaging photo for fragile items. JPEG or PNG, up to 2 MB.</small>
      </label>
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
            ['Awaiting review', cases.filter(entry => ['requested', 'under_review', 'pending_admin_approval'].includes(caseStatus(entry))).length, 'circle'],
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
                    {STATUSES.map(value => <option key={value} value={value}>{STATUS_LABELS[value]}</option>)}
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

export function OrderReturnRequest({ orderNumber = '', startRequest = false }) {
  const [view, setView] = useState(startRequest ? 'start' : 'requests');
  const [selectedCase, setSelectedCase] = useState(null);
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
    Promise.all([resolutionRequest('session', options), resolutionRequest('overview', options), ordersApi.list(0, orderNumber)])
      .then(([session, details, purchases]) => {
        if (controller.signal.aborted) return;
        if (!purchases.success) throw new Error(purchases.message || 'Could not load completed orders.');
        setLoadError(null);
        setOverview({
          token: session.token,
          items: details.items,
          cases: details.cases,
          reasons: details.reasons,
          standardReason: details.standard_reason,
          orders: purchases.data,
          nextOffset: purchases.next_offset,
          refundWindowDays: purchases.refund_request_window_days,
        });
      })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error); });
    return () => controller.abort();
  }, [attempt, orderNumber]);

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
        cases: [{ ...result, order_item_id: selectedItem }, ...current.cases.filter(entry => String(entry.id) !== String(result.id))],
      }));
      setSelectedItem(null);
      setReference({ id: result.id, item: selectedItem, status: result.workflow_status });
      setAttempt(previous => previous + 1);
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
      const result = await ordersApi.list(overview.nextOffset, orderNumber);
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

  const eligibleItems = new Map((overview?.items || []).map(item => [String(item.id), item]));
  const itemRequests = new Map();
  const orderRequests = new Map();
  for (const entry of overview?.cases || []) {
    const requests = entry.order_item_id == null ? orderRequests : itemRequests;
    const key = String(entry.order_item_id ?? entry.order_id);
    // The overview is newest first. Keep the latest request for each item or order.
    if (!requests.has(key)) requests.set(key, entry);
  }

  return (
    <section className="order-case-workspace case-desk account-return-request" aria-labelledby="return-request-title">
      <h2 id="return-request-title" className="purchase-request-heading">Return / refund</h2>
      <div className="purchase-request-controls" role="group" aria-label="Return and refund views">
        <button type="button" aria-pressed={view === 'requests'} onClick={() => setView('requests')}>My requests</button>
        <button type="button" aria-pressed={view === 'start'} onClick={() => setView('start')}>Start a request</button>
      </div>
      {!overview && !loadError && <p role="status">Loading completed orders…</p>}
      {loadError && (
        <div className="case-desk__error" role="alert">
          <p>{loadError.message}</p>
          {loadError.status === 401 ? <Link to="/login">Sign in</Link> : (
            <button type="button" onClick={() => { setLoadError(null); setAttempt(previous => previous + 1); }}>Try again</button>
          )}
        </div>
      )}
      {overview && view === 'requests' && (
        <div className="purchase-request-list">
          {overview.cases.length === 0 && <p className="purchase-message">You haven't filed any return or refund requests.</p>}
          {overview.cases.map(request => <RequestCard key={request.id} request={request} onOpen={setSelectedCase} />)}
        </div>
      )}
      {overview && view === 'start' && (
        <>
          {orderNumber && <Link className="purchase-button purchase-list__more" to="/purchase-history?tab=returns&view=start">See all completed orders</Link>}
          {!overview.orders.length && <p>{orderNumber ? 'This completed order is unavailable.' : 'Your completed orders will appear here after delivery.'}</p>}
          {overview?.orders.length > 0 && (
            <p>
              Standard requests are open for {overview.refundWindowDays} days after delivery.
              You can still report defects or other product issues after that. <Link to="/terms#return">Return and refund conditions</Link>
            </p>
          )}
          {overview?.orders.map(order => (
            <article key={order.id} className="case-request-order">
              <header className="case-request-order-header">
                <h2>Order {order.order_no}</h2>
                <p>Paid by <strong>{formatPaidBy(order.payment_method)}</strong></p>
                <p>
                  {order.refund_window_expired ? 'Standard request window closed on ' : 'Standard requests by '}
                  <time dateTime={order.refund_request_deadline}>
                    {refundDeadlineFormat.format(new Date(order.refund_request_deadline))} PHT
                  </time>
                </p>
              </header>
              <ul className="case-request-items">
                {order.items.map(item => {
                  const eligibility = eligibleItems.get(String(item.id));
                  const canRequest = Boolean(eligibility);
                  const open = canRequest && selectedItem === item.id;
                  const request = itemRequests.get(String(item.id)) ?? orderRequests.get(String(order.id));
                  const requestStatus = request ? caseStatus(request) : null;
                  const status = requestStatus ?? (order.payment_status === 'paid' ? 'ineligible' : order.payment_status);
                  return (
                    <li key={item.id}>
                      <div className="case-request-item">
                        <PurchaseItem item={item} showStore />
                        {canRequest ? (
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
                        ) : request ? (
                          <button type="button" onClick={() => setSelectedCase(request.id)}>
                            View request · {CUSTOMER_REQUEST_STATUSES[status]}
                          </button>
                        ) : (
                          <small className="case-request-status" data-status={status}>
                            {CUSTOMER_REQUEST_STATUSES[status] || CUSTOMER_REQUEST_STATUSES.ineligible}
                          </small>
                        )}
                      </div>
                      {open && (
                        <FileRequestForm
                          item={item}
                          reasons={overview.reasons}
                          standardReason={overview.standardReason}
                          eligibility={eligibility}
                          onSubmit={handleSubmit}
                          saving={saving}
                          error={submitError}
                        />
                      )}
                      {reference?.item === item.id && (
                        <p className="case-request-confirmation" role="status">
                          {caseNumber(reference.id)} · {CUSTOMER_REQUEST_STATUSES[reference.status]}.
                          {reference.status === 'auto_approved' && ' Your payout is pending.'}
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
        </>
      )}
      {selectedCase !== null && overview && (
        <CaseDialog key={selectedCase} selection={selectedCase} token={overview.token} customer
          onClose={() => setSelectedCase(null)} onSaved={() => setAttempt(previous => previous + 1)} />
      )}
    </section>
  );
}
