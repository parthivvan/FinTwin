import { useEffect, useState } from 'react';
import { previewDecision } from '../api';
import { currency } from '../lib/format';

export default function PriceComparison({ run, onReview }) {
  const [price, setPrice] = useState(String(run.inputs.price));
  const [comparison, setComparison] = useState(null);
  const [problem, setProblem] = useState('');
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setProblem('');
    setFailed(false);
    setComparison(null);
    if (price === '' || Number(price) === Number(run.inputs.price)) return;
    if (Number(price) > 1e9) {
      setProblem('Enter a price up to ' + currency(1e9) + '.');
      return;
    }
    if (Number(price) < Number(run.inputs.deposit)) {
      setProblem('Choose a price at least as large as the down payment, or edit both assumptions.');
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const reply = await previewDecision({basis:run.basis,inputs:{...run.inputs,price:Number(price)}});
        if (active) setComparison(reply.result);
      } catch {
        if (active) {
          setProblem('Could not update the preview. Your confirmed decision is unchanged.');
          setFailed(true);
        }
      }
    }, 160);
    return () => { active = false; clearTimeout(timer); };
  }, [run,price,retry]);
  const changed = price !== '' && Number(price) !== Number(run.inputs.price);
  return <div className="decision-quick"><label>Try a different car price (₹)
    <input type="number" min={run.inputs.deposit} max={1e9} step="0.01" value={price}
      aria-describedby="price-preview" onChange={event=>setPrice(event.target.value)}/></label>
    <div id="price-preview" aria-live="polite">{problem || (changed && !comparison && 'Calculating preview…')}
      {failed && <button type="button" onClick={() => setRetry(n => n + 1)}>Retry preview</button>}
      {comparison && <>
      <strong>Price preview · {currency(price)}</strong>
      <p>EMI {currency(comparison.purchase.emi)} · Lowest cash {currency(comparison.purchase.low_cash)} · Goal delay {comparison.delay == null ? 'beyond projection' : comparison.delay+(comparison.delay === 1 ? ' month' : ' months')}.</p>
      <button type="button" onClick={()=>onReview(Number(price))}>Review this price</button>
    </>}</div></div>;
}

