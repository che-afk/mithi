import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../components/shared/Navbar';
import Footer from '../components/shared/Footer';
import { OrderReturnRequest } from '../components/shared/OrderCaseWorkspace';
import { PurchaseItem, PurchaseStore } from '../components/shared/PurchaseCard';
import { formatPurchaseDate, purchaseMoney } from '../components/shared/purchaseFormat';
import { formatPaymentMethod } from '../components/shared/paymentMethod';
import { cartApi, ordersApi } from '../api/auth';

function normalizeOrders(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Map();

  for (const raw of rawList) {
    if (!raw || typeof raw !== "object") continue;
    const key = String(raw.id ?? raw.order_no ?? "").trim();
    if (!key) continue;

    if (!seen.has(key)) {
      seen.set(key, {
        ...raw,
        items: Array.isArray(raw.items) ? [...raw.items] : [],
      });
    } else if (Array.isArray(raw.items) && raw.items.length > 0) {
      const existing = seen.get(key);
      const itemKeys = new Set(
        existing.items.map(
          (it, idx) =>
            `${it.id ?? it.order_item_id ?? ""}|${it.name ?? ""}|${it.size ?? ""}|${it.color ?? ""}|${it.quantity ?? idx}`,
        ),
      );
      for (let idx = 0; idx < raw.items.length; idx += 1) {
        const it = raw.items[idx];
        const ik = `${it.id ?? it.order_item_id ?? ""}|${it.name ?? ""}|${it.size ?? ""}|${it.color ?? ""}|${it.quantity ?? idx}`;
        if (!itemKeys.has(ik)) {
          itemKeys.add(ik);
          existing.items.push(it);
        }
      }
    }
  }

  return Array.from(seen.values());
}

function CompletedOrder({ order }) {
  const navigate = useNavigate();
  const [adding, setAdding] = useState(null);
  const [error, setError] = useState('');
  const shops = [...new Set(order.items.map(item => item.store_name).filter(Boolean))];
  const quantity = order.items.reduce((total, item) => total + Number(item.quantity || 0), 0);
  const orderNumber = order.order_no;
  const returnLink = '/purchase-history?' + new URLSearchParams({ tab: 'returns', order: orderNumber });

  async function buyAgain(item) {
    if (adding !== null) return;
    setError('');
    setAdding(item.id);
    try {
      const result = await cartApi.add(item.product_id, item.quantity, item.variant_id);
      if (!result.success) throw new Error(result.message || 'Could not add this item to your cart.');
      if (Array.isArray(result.data?.carts)) {
        const count = result.data.carts.reduce((total, cart) => total + Number(cart.item_count || 0), 0);
        window.dispatchEvent(new CustomEvent('mithi:cart', { detail: { count } }));
      }
      navigate('/cart');
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(null);
    }
  }

  return (
    <article className="purchase-card">
      <header className="purchase-card__header">
        <div>
          <h2><PurchaseStore name={shops.join(' · ') || 'Marketplace order'} /></h2>
          <p>Order {orderNumber} · {formatPurchaseDate(order.created_at)}{order.payment_status === 'refunded' ? ' · Payment refunded' : ''}</p>
        </div>
        <span className="purchase-status" data-status="completed">Completed</span>
      </header>

      <ul className="purchase-card__items">
        {order.items.map((item, index) => (
          <li key={item.id ?? index} className="purchase-card__line">
            <PurchaseItem item={item} showStore={shops.length > 1} />
            {item.product_id && (item.variant_id || !(item.size || item.color)) ? (
              <button type="button" className="purchase-button" disabled={adding !== null} onClick={() => buyAgain(item)}
                aria-label={(adding === item.id ? 'Adding ' : 'Buy again: ') + item.name}>
                {adding === item.id ? 'Adding…' : 'Buy again'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="purchase-card__summary">
        <dl className="purchase-card__totals">
          <div><dt>Paid by</dt><dd>{formatPaymentMethod(order.payment_method)}</dd></div>
          <div><dt>Shipping</dt><dd>{order.shipping_fee > 0 ? purchaseMoney(order.shipping_fee) : 'Free'}</dd></div>
          <div><dt>Total · {quantity} {quantity === 1 ? 'item' : 'items'}</dt><dd>{purchaseMoney(order.total)}</dd></div>
        </dl>
        <Link className="purchase-button purchase-button--primary" to={returnLink}>Return / refund</Link>
        {error && <p className="purchase-message purchase-message--error" role="alert">{error}</p>}
      </div>
    </article>
  );
}

function CompletedOrders() {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  const [authRequired, setAuthRequired] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let active = true;
    ordersApi.list().then(result => {
      if (!active) return;
      if (result.auth_required) setAuthRequired(true);
      else if (!result.success) setError(result.message || 'Could not load your purchases.');
      else setPage({ orders: normalizeOrders(result.data), nextOffset: result.next_offset });
    });
    return () => { active = false; };
  }, []);

  async function loadMore() {
    setLoadingMore(true);
    setError('');
    const result = await ordersApi.list(page.nextOffset);
    if (!result.success) {
      setError(result.message || 'Could not load more purchases.');
    } else {
      setPage(current => ({
        orders: normalizeOrders([...current.orders, ...result.data]),
        nextOffset: result.next_offset,
      }));
    }
    setLoadingMore(false);
  }

  return (
    <section className="purchase-list" aria-label="Completed orders">
      {!page && !error && !authRequired && <p className="purchase-message" role="status">Loading your purchases…</p>}
      {error && <p className="purchase-message purchase-message--error" role="alert">{error}</p>}
      {authRequired && (
        <div className="purchase-message">
          <p>Sign in to see your completed orders.</p>
          <Link className="purchase-button purchase-button--primary" to="/login">Sign in</Link>
        </div>
      )}
      {page?.orders.length === 0 && (
        <div className="purchase-message">
          <p>Completed orders will appear here after delivery.</p>
          <Link className="purchase-button" to="/">Start shopping</Link>
        </div>
      )}
      {page?.orders.map(order => <CompletedOrder key={order.id ?? order.order_no} order={order} />)}
      {page?.nextOffset != null && (
        <button className="purchase-button purchase-list__more" type="button" disabled={loadingMore} onClick={loadMore}>
          {loadingMore ? 'Loading…' : 'Load more orders'}
        </button>
      )}
    </section>
  );
}

export default function PurchaseHistoryPage() {
  const [params] = useSearchParams();
  const returns = params.get('tab') === 'returns';
  const order = params.get('order') || '';
  const start = params.get('view') === 'start' || !!order;

  return (
    <>
      <Navbar />
      <main className="purchase-history">
        <header className="purchase-history__heading">
          <h1>My purchases</h1>
          <Link to="/delivery-status">Track orders</Link>
        </header>
        <nav className="purchase-tabs" aria-label="Purchase views">
          <Link to="/purchase-history" aria-current={!returns ? 'page' : undefined}>Completed</Link>
          <Link to="/purchase-history?tab=returns" aria-current={returns ? 'page' : undefined}>Return / refund</Link>
        </nav>
        {returns
          ? <OrderReturnRequest key={order + String(start)} orderNumber={order} startRequest={start} />
          : <CompletedOrders />}
      </main>
      <Footer />
    </>
  );
}
