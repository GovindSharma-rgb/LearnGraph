export function RouteShell({ title, accessibleTitle, children }) {
  return <section aria-labelledby="page-heading" className="page-shell space-y-6"><h1 id="page-heading" aria-label={accessibleTitle}>{title}</h1>{children || <p>This page is not available yet.</p>}</section>;
}
