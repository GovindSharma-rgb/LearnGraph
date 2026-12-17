import HomeDesign from './HomeDesign';
import { Link, useRouteError } from 'react-router-dom';
import { RouteShell } from '../components/RouteShell';
import { ErrorState } from '../components/ErrorState';
export function HomePage() { return <HomeDesign />; }
export function NotFoundPage() {
  return <RouteShell title="Page not found"><p>The address does not match an available page.</p><Link to="/">Return home</Link></RouteShell>;
}
export function RouteErrorPage() {
  useRouteError(); // Intentionally do not render internal exceptions or response bodies.
  return <main className="mx-auto max-w-3xl p-6"><h1 className="text-2xl font-semibold">Unable to load this page</h1><ErrorState onRetry={() => window.location.reload()} /><Link to="/">Return home</Link></main>;
}
