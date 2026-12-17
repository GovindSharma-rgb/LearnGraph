import { DesignIcon } from '../../../components/DesignIcon';
import { Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../../components/Button';
import { LoadingState } from '../../../components/LoadingState';
import { ErrorState } from '../../../components/ErrorState';
import { curriculumApi, curriculumError } from './curriculumApi';

export const definitions = {
  batches: { label: 'batch', fields: [['batchName', 'Batch name', 120]], title: (row) => row.batchName },
  semesters: { label: 'semester', fields: [['semesterNumber', 'Semester number', null]], title: (row) => `Semester ${row.semesterNumber}` },
  subjects: { label: 'subject', fields: [['subjectName', 'Subject name', 160], ['subjectCode', 'Subject code', 40]], title: (row) => `${row.subjectName} (${row.subjectCode})` },
  classes: { label: 'class', fields: [['className', 'Class name', 160]], title: (row) => row.className },
};

export function useResourcePage(kind, parent, page, revision = 0) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, data: null, error: '' });
    curriculumApi.list(kind, parent, page, controller.signal).then((data) => {
      if (!controller.signal.aborted) setState({ loading: false, data, error: '' });
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ loading: false, data: null, error: curriculumError(error) });
    });
    return () => controller.abort();
  }, [kind, parent, page, revision, retry]);
  return { ...state, retry: () => setRetry((value) => value + 1) };
}

export function Pagination({ data, page, onChange, disabled = false }) {
  if (!data) return null;
  return <div className="flex flex-wrap items-center gap-3 py-3" aria-label="Pagination">
    <Button disabled={disabled || page === 0} onClick={() => onChange(page - 1)}>Previous</Button>
    <span>Page {page + 1} of {Math.max(1, data.totalPages)} · {data.totalElements} records</span>
    <Button disabled={disabled || page + 1 >= data.totalPages} onClick={() => onChange(page + 1)}>Next</Button>
  </div>;
}

export function ParentPicker({ kind, parent, value, onChange }) {
  const [page, setPage] = useState(0);
  const result = useResourcePage(kind, parent, page);
  const definition = definitions[kind];
  const inputId = `select-${kind}`;
  return <section className="parent-picker min-w-0 rounded border p-4" aria-label={`${definition.label} selection`}>
    <label htmlFor={inputId} className="mb-2 block font-semibold">Select {definition.label}</label>
    {result.loading ? <LoadingState /> : result.error ? <ErrorState message={result.error} onRetry={result.retry} /> : <>
      {result.data.items.length === 0 ? <p>No {kind} available. Create one in its management screen.</p> : <select id={inputId} className="w-full min-w-0 rounded border p-2" value={value?.id || ''} onChange={(event) => onChange(result.data.items.find((row) => row.id === event.target.value) || null)}>
        <option value="">Choose a {definition.label}</option>
        {result.data.items.map((row) => <option key={row.id} value={row.id}>{definition.title(row)}</option>)}
      </select>}
      {result.data.totalPages > 1 && <Pagination data={result.data} page={page} onChange={(next) => { onChange(null); setPage(next); }} />}
    </>}
  </section>;
}

export function ResourceManager({ kind, parent = null, navigationContext }) {
  const definition = definitions[kind];
  const iconFrame = kind === 'classes' ? '4572' : '5709';
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const result = useResourcePage(kind, parent, page, revision);
  const [editor, setEditor] = useState(null);
  const [values, setValues] = useState({});
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (result.data && page > 0 && result.data.items.length === 0) setPage(Math.max(0, result.data.totalPages - 1));
  }, [result.data, page]);
  const openEditor = (row) => { setError(''); setSuccess(''); setDeleting(null); setEditor(row || {}); setValues(row || {}); };
  async function mutate(action, message) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError(''); setSuccess('');
    try {
      await action();
      if (mounted.current) { setEditor(null); setDeleting(null); setSuccess(message); setRevision((value) => value + 1); }
    } catch (failure) { if (mounted.current) setError(curriculumError(failure)); }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  }
  function save(event) {
    event.preventDefault();
    if (definition.fields.some(([key]) => !String(values[key] ?? '').trim())) { setError('Complete all required fields.'); return; }
    mutate(() => editor.id ? curriculumApi.update(kind, editor.id, values) : curriculumApi.create(kind, parent, values), `${definition.label} saved successfully.`);
  }
  return <section className="min-w-0 space-y-4" aria-label={`${definition.label} management`}>
    <div className="flex flex-wrap gap-3"><Button variant="primary" disabled={busy} onClick={() => openEditor(null)}>Add {definition.label}</Button><Button disabled={busy || result.loading} onClick={() => { setEditor(null); setDeleting(null); setError(''); setSuccess(''); result.retry(); }}>Refresh list</Button></div>
    <label className="block">Search {kind} on this page<input type="search" className="resource-search" placeholder={`Search ${kind}…`} value={search} onChange={event => setSearch(event.target.value)} /></label>
    {success && <p role="status">{success}</p>}
    {error && <ErrorState message={error} />}
    {editor && <form onSubmit={save} aria-label={`${editor.id ? 'Edit' : 'Add'} ${definition.label}`} className="space-y-3 rounded border p-4">
      <h2 className="text-lg font-semibold">{editor.id ? 'Edit' : 'Add'} {definition.label}</h2>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        {definition.fields.map(([key, label, maxLength]) => <label key={key} className="block min-w-0">{label}<input autoFocus={key === definition.fields[0][0]} required type={key === 'semesterNumber' ? 'number' : 'text'} min={key === 'semesterNumber' ? 1 : undefined} max={key === 'semesterNumber' ? 32767 : undefined} step={key === 'semesterNumber' ? 1 : undefined} maxLength={maxLength || undefined} value={values[key] ?? ''} onChange={(event) => setValues({ ...values, [key]: event.target.value })} className="mt-1 w-full min-w-0 rounded border p-2" /></label>)}
      </fieldset>
      <div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy}>Save {definition.label}</Button><Button type="button" disabled={busy} onClick={() => { setEditor(null); setError(''); }}>Cancel</Button></div>
    </form>}
    {deleting && <section role="alertdialog" aria-labelledby="delete-title" aria-describedby="delete-description" className="space-y-3 rounded border-2 p-4">
      <h2 id="delete-title" className="font-semibold">Delete {definition.title(deleting)}?</h2>
      <p id="delete-description">This permanently deletes this {definition.label}, all academic content beneath it, and related topic dependency links. This cannot be undone.</p>
      <div className="flex flex-wrap gap-3"><Button autoFocus disabled={busy} onClick={() => { setDeleting(null); setError(''); }}>Cancel deletion</Button><Button disabled={busy} onClick={() => mutate(() => curriculumApi.remove(kind, deleting.id), `${definition.label} deleted successfully.`)}>Confirm deletion</Button></div>
    </section>}
    {busy && <LoadingState message="Saving changes…" />}
    {result.loading ? <LoadingState /> : result.error ? <ErrorState message={result.error} onRetry={result.retry} /> : <>
      {result.data.items.length === 0 ? <p>No {kind} yet.</p> : <ul className="resource-grid">
        {result.data.items.filter(row => definition.title(row).toLowerCase().includes(search.toLowerCase())).map((row) => <li key={row.id} className="resource-card">
          <span className="card-tag">{kind === 'subjects' ? row.subjectCode : definition.label}</span><div className="min-w-0"><h3 className="break-words font-semibold">{definition.title(row)}</h3></div>
          <div className="card-footer"><Button disabled={busy} aria-label={`Edit ${definition.title(row)}`} onClick={() => openEditor(row)}><DesignIcon frame={iconFrame} name="edit" />Edit</Button><Button disabled={busy} aria-label={`Delete ${definition.title(row)}`} onClick={() => { setEditor(null); setError(''); setSuccess(''); setDeleting(row); }}><DesignIcon frame={iconFrame} name="delete" />Delete</Button>{kind === 'subjects' && <Link to="/teacher/classes" state={{ ...navigationContext, subject: row }}>Explore <DesignIcon frame={iconFrame} name="arrow" /></Link>}{kind === 'classes' && <Link to={`/teacher/topics?classId=${row.id}`}>Explore <DesignIcon frame={iconFrame} name="arrow" /></Link>}</div>
        </li>)}
      </ul>}
      {search && result.data.items.length > 0 && !result.data.items.some(row => definition.title(row).toLowerCase().includes(search.toLowerCase())) && <p role="status">No matching {kind} on this page.</p>}
      <Pagination data={result.data} page={page} disabled={busy} onChange={(next) => { setPage(next); setEditor(null); setDeleting(null); setSuccess(''); setError(''); }} />
    </>}
  </section>;
}
