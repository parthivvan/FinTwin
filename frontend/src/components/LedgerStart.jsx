import { Link } from 'react-router-dom';
import { BookOpen, ArrowRight } from 'lucide-react';

export default function LedgerStart({ title, description, page }) {
  return (
    <div className={'page-container ' + page}>
      <section className="ledger-start">
        <BookOpen aria-hidden="true" />
        <h1>{title}</h1>
        <p>{description}</p>
        <Link to="/records">
          Add your first month <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link to="/decision">Open Decision Lab</Link>
      </section>
    </div>
  );
}
