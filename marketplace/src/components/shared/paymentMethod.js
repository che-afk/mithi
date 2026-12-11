const paymentMethodLabels = new Map([
  ['cod', 'Cash on Delivery(COD)'],
  ['gcash', 'GCash'],
  ['card', 'Credit/Debit'],
]);

export function formatPaymentMethod(method) {
  return paymentMethodLabels.get(method) ?? (method || 'Not recorded');
}

export function formatPaidBy(method) {
  const methodKey = typeof method === 'string' ? method.trim().toLowerCase() : null;
  return paymentMethodLabels.get(methodKey) ?? `${paymentMethodLabels.get('cod')} (assumed)`;
}
