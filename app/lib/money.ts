export type Money = { amount: string; currencyCode: string };

export function formatMoney(money: Money) {
  const amount = Number(money.amount);
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: money.currencyCode,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
