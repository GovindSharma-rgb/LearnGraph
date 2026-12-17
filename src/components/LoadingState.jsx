import { LoaderCircle } from 'lucide-react';
export function LoadingState({ message = 'Loading page…' }) {
  return <div role="status" aria-live="polite" className="flex items-center gap-2 py-6"><LoaderCircle aria-hidden="true" size={20} className="motion-safe:animate-spin" />{message}</div>;
}
