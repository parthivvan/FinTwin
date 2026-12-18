/**
 * Suspense fallback shown while a lazy-loaded route is resolving.
 */
export default function PageFallback() {
  return (
    <div className="page-fallback" role="status" aria-live="polite">
      <div className="loading-lines" aria-hidden="true"><i/><i/><i/></div>
      <span>Loading workspace…</span>
    </div>
  );
}