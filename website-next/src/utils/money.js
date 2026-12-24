/** 1234.5 → "₹1,234.50", 1200 → "₹1,200" */
export const rupees = (amount) => {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};
