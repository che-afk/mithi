import { useState } from "react";

export default function OrderItemThumb({ item }) {
  const [failed, setFailed] = useState(false);
  if (!item.image || failed)
    return (
      <span style={{ fontSize: 11, color: "var(--muted)" }}>{item.name}</span>
    );
  return (
    <img
      src={item.image}
      alt={item.name}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
      onError={() => setFailed(true)}
    />
  );
}
