const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** What stands between the dishes and the total: discount, service charge, GST. Nothing if there is none of it. */
const BillLines = ({ bill, line }) => {
  const rows = [
    ['Discount', -bill.discount, bill.couponCode],
    ['Service charge', bill.serviceCharge],
    ['Delivery charge', bill.deliveryCharge],
    ...(bill.taxLines || []).flatMap(({ rate, tax }) => {
      const half = Math.round(tax * 50) / 100;
      const note = bill.pricesIncludeTax ? 'included' : '';
      return [[`CGST ${rate / 2}%`, half, note], [`SGST ${rate / 2}%`, Math.round((tax - half) * 100) / 100, note]];
    }),
    ['Round off', bill.roundOff],
  ].filter(([, amount]) => amount);
  if (!rows.length) return null;
  return (
    <>
      <div className={line}><span>Dishes</span><span>{money(bill.subtotal)}</span></div>
      {rows.map(([label, amount, note]) => (
        <div className={line} key={label}><span>{label}{note && ` (${note})`}</span><span>{amount < 0 ? '−' : ''}{money(Math.abs(amount))}</span></div>
      ))}
    </>
  );
};

export default BillLines;
