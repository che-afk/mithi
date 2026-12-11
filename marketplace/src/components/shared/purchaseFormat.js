const currency = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const dateTime = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' });

export function purchaseMoney(value) {
  return currency.format(Number(value));
}

export function formatPurchaseDate(value) {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? value : dateTime.format(date);
}
