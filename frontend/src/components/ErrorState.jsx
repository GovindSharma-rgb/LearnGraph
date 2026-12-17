import { AlertCircle } from 'lucide-react';
import { Button } from './Button';
export function ErrorState({ message = 'Something went wrong. Please try again.', onRetry }) {
  return <div role="alert" className="space-y-3 py-4"><p className="flex items-center gap-2"><AlertCircle aria-hidden="true" size={20} />{message}</p>{onRetry && <Button onClick={onRetry}>Try again</Button>}</div>;
}
