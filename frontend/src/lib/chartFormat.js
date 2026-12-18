const compactFormatter = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
export const compactINR = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return `${n < 0 ? '-' : ''}₹${compactFormatter.format(Math.abs(n))}`;
};
