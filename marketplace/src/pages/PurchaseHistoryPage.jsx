import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/shared/Navbar";
import Footer from "../components/shared/Footer";
import OrderItemThumb from "../components/shared/OrderItemThumb";
import { ordersApi } from "../api/auth";

const peso = (n) =>
  "₱" + Number(n).toLocaleString("en-PH", { minimumFractionDigits: 2 });
const dateFmt = (v) =>
  v
    ? new Date(v.replace(" ", "T")).toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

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

export default function PurchaseHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    ordersApi.list().then(result => {
      if (!active) return;
      if (result.auth_required) setAuthRequired(true);
      else if (!result.success) setError(result.message || "Could not load your purchases.");
      else setOrders(normalizeOrders(result.data));
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return (
    <>
      <Navbar />
      <main
        style={{
          maxWidth: 1100,
          margin: "40px auto",
          padding: "0 clamp(14px,3vw,40px) 60px",
        }}
      >
        <nav
          aria-label="Breadcrumb"
          style={{ fontSize: 13, color: "var(--muted)", marginBottom: 18 }}
        >
          <Link
            to="/"
            style={{ color: "var(--slate)", textDecoration: "none" }}
          >
            Home
          </Link>
          <span style={{ margin: "0 8px" }}>&gt;</span>
          <span style={{ color: "var(--slate-d)", fontWeight: 600 }}>
            Purchase History
          </span>
        </nav>

        <h1
          style={{
            fontFamily: "'Montserrat Alternates', sans-serif",
            fontSize: "clamp(26px,4vw,34px)",
            fontWeight: 900,
            color: "var(--slate)",
            marginBottom: 24,
          }}
        >
          Purchase History
        </h1>

        {loading && (
          <p style={{ color: "var(--muted)" }}>Loading your completed purchases…</p>
        )}
        {error && <p style={{ color: "#E5484D" }}>{error}</p>}

        {authRequired && (
          <div
            style={{
              background: "#fff",
              border: "1px solid #f0eade",
              borderRadius: 16,
              padding: 32,
              textAlign: "center",
            }}
          >
            <p style={{ color: "var(--slate)", marginBottom: 16 }}>
              Please log in to see your completed purchases.
            </p>
            <Link
              to="/login"
              className="buy"
              style={{ display: "inline-block", textDecoration: "none" }}
            >
              Go to Login
            </Link>
          </div>
        )}

        {!loading && !error && !authRequired && orders.length === 0 && (
          <div
            style={{
              background: "#fff",
              border: "1px solid #f0eade",
              borderRadius: 16,
              padding: 32,
              textAlign: "center",
            }}
          >
            <p style={{ color: "var(--muted)" }}>
              Completed purchases will appear here after delivery.
            </p>
            <Link
              to="/"
              className="buy"
              style={{
                display: "inline-block",
                textDecoration: "none",
                marginTop: 12,
              }}
            >
              Start shopping
            </Link>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {orders.map((order) => (
            <section
              key={order.id ?? order.order_no}
              style={{
                background: "#fff",
                border: "1px solid #f0eade",
                borderRadius: 16,
                overflow: "hidden",
              }}
            >
              <header
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  padding: "16px 24px",
                  background: "var(--cream)",
                  borderBottom: "1px solid #f0eade",
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: "'Montserrat', sans-serif",
                      fontWeight: 800,
                      fontSize: 16,
                      color: "var(--slate)",
                    }}
                  >
                    {order.order_no}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    {dateFmt(order.created_at)}
                  </div>
                </div>
                <span
                  style={{
                    padding: "5px 14px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    background: "#e6f6ec",
                    color: "#2f8a68",
                  }}
                >
                  Completed
                </span>
              </header>

              <div style={{ padding: 24 }}>
                {order.items.map((it, i) => (
                  <div
                    key={
                      it.id ??
                      it.order_item_id ??
                      `${order.id ?? order.order_no}-${it.name}-${i}`
                    }
                    style={{
                      display: "grid",
                      gridTemplateColumns: "56px minmax(0,1fr) auto",
                      gap: 14,
                      alignItems: "center",
                      padding: "10px 0",
                      borderTop: i ? "1px dashed #f0eade" : 0,
                    }}
                  >
                    <div
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: 10,
                        background: "#f0eade",
                        overflow: "hidden",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <OrderItemThumb item={it} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 14,
                          color: "var(--slate-d)",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {it.name}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        {[it.size, it.color].filter(Boolean).join(" · ")}{" "}
                        {it.quantity ? `× ${it.quantity}` : ""}
                      </div>
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        color: "var(--slate)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {peso(it.subtotal)}
                    </div>
                  </div>
                ))}

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
                    gap: 12,
                    marginTop: 16,
                    paddingTop: 16,
                    borderTop: "1px solid #f0eade",
                    fontSize: 13,
                  }}
                >
                  <div>
                    <span style={{ color: "var(--muted)" }}>Payment: </span>
                    <strong style={{ textTransform: "capitalize" }}>
                      {order.payment_method || "—"}
                    </strong>{" "}
                    ({order.payment_status})
                  </div>
                  <div>
                    <span style={{ color: "var(--muted)" }}>Shipping: </span>
                    <strong>
                      {order.shipping_fee > 0
                        ? peso(order.shipping_fee)
                        : "Free"}
                    </strong>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span style={{ color: "var(--muted)" }}>Total: </span>
                    <strong style={{ color: "var(--orange)" }}>
                      {peso(order.total)}
                    </strong>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    justifyContent: "flex-end",
                    flexWrap: "wrap",
                    alignItems: "center",
                    marginTop: 16,
                  }}
                >
                  <Link
                    to="/"
                    className="buy"
                    style={{ textDecoration: "none" }}
                  >
                    Buy again
                  </Link>
                </div>
              </div>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}