/** Shown instantly on navigation (loading.tsx) while the server prepares the page. */
export function PageSkeleton() {
  return (
    <div className="sk-page" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="sk sk-title" />
      <div className="sk sk-line" />
      <div className="sk-grid">
        <div className="sk sk-card" />
        <div className="sk sk-card" />
        <div className="sk sk-card" />
      </div>
      <div className="sk sk-block" />
    </div>
  );
}
