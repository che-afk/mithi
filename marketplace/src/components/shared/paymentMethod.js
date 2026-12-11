const paymentMethodLabels = {
  cod: 'Cash on Delivery(COD)',
  gcash: 'GCash',
  card: 'Credit/Debit',
};

export function formatPaymentMethod(method) {
  return Object.hasOwn(paymentMethodLabels, method) ? paymentMethodLabels[method] : method || 'Not recorded';
}
