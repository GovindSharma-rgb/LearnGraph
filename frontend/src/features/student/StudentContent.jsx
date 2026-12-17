import { useState, useEffect } from 'react';
import { safeResourceUrl, studentError } from './studentApi';

export function usePublicContent(key, load, formatError = studentError) {
  const [state, setState] = useState({ key: null, loading: true, data: null, error: '' });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ key, loading: true, data: null, error: '' });
    load(controller.signal).then((data) => {
      if (!controller.signal.aborted) setState({ key, loading: false, data, error: '' });
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ key, loading: false, data: null, error: formatError(error) });
    });
    return () => controller.abort();
    // key includes every request parameter; load closures are intentionally not dependencies.
  }, [key, revision]);
  return { ...(state.key === key ? state : { loading: true, data: null, error: '' }), retry: () => setRevision((n) => n + 1) };
}

export function ResourceLink({ label, url }) {
  const safe = safeResourceUrl(url);
  return <section className="min-w-0 space-y-2 rounded border p-4"><h3 className="font-semibold">{label}</h3>{safe ? <a className="break-words" href={safe} target="_blank" rel="noopener noreferrer">Open {label.toLowerCase()} (opens in a new tab)</a> : <p>No {label.toLowerCase()} available.</p>}</section>;
}
