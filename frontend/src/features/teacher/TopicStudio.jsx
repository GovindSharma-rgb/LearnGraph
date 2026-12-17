import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { ParentPicker } from './management/ResourceManager';
import { topicApi, topicError } from './management/topicApi';
import { studentApi, validId } from '../student/studentApi';
import { Graph } from '../student/graph/GraphPage';
const blank = () => ({ topicName:'', description:'', lectureUrl:'', notesUrl:'', prerequisiteTopicIds:[] });

function Studio({ classId }) {
  const [rows, setRows] = useState(null);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(null);
  const [values, setValues] = useState(blank);
  const [existing, setExisting] = useState([]);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailReady, setDetailReady] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [success, setSuccess] = useState('');
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();setRows(null);setLoadError('');
    studentApi.list('topics', classId, page, controller.signal).then(data => { if (!controller.signal.aborted) setRows(data); }).catch(() => { if (!controller.signal.aborted) setLoadError('Unable to load topics. Try again.'); });
    return () => controller.abort();
  }, [classId, page, revision]);
  useEffect(() => {
    if (!selected) { setValues(blank());setExisting([]);setLoadingDetail(false);setDetailReady(true);return; }
    const controller = new AbortController();setLoadingDetail(true);setDetailReady(false);setError('');
    topicApi.detail(selected, controller.signal).then(detail => {
      if (!controller.signal.aborted) { setValues({ ...detail.topic, prerequisiteTopicIds:detail.prerequisites.map(p => p.prerequisiteTopicId) });setExisting(detail.prerequisites);setLoadingDetail(false);setDetailReady(true); }
    }).catch(() => { if (!controller.signal.aborted) { setError('Unable to load this topic. Select it again to retry.');setLoadingDetail(false); } });
    return () => controller.abort();
  }, [selected, revision]);
  const reset = () => { setSelected(null);setValues(blank());setExisting([]);setError('');setDeleting(false); };
  async function mutate(remove = false) {
    if (pending.current) return;
    pending.current = true;setBusy(true);setError('');setSuccess('');
    try {
      if (remove) await topicApi.remove(selected); else await topicApi.save(selected, classId, values);
      if (mounted.current) { reset();setSuccess(remove ? 'Topic deleted.' : 'Topic and prerequisites saved.');setRevision(r => r + 1); }
    } catch (failure) { if (mounted.current) setError(topicError(failure)); }
    finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  const choices = new Map(existing.map(p => [p.prerequisiteTopicId, p.prerequisiteTopicName]));
  rows?.items.forEach(row => { if (row.id !== selected) choices.set(row.id, row.topicName); });
  return <div className="studio-grid"><aside className="topic-editor"><h1>{selected ? 'Edit Topic' : 'Add Topic'}</h1><p className="text-sm text-slate-500">Build your class dependency tree.</p>
    {success && <p role="status" className="card-context">{success}</p>}{error && <ErrorState message={error} />}
    {loadingDetail ? <LoadingState message="Loading topic…" /> : <form onSubmit={event => { event.preventDefault();mutate(); }} className="space-y-5"><fieldset disabled={busy || !detailReady} className="space-y-5">
      {[['topicName','Topic name','text',200],['lectureUrl','Lecture link','url',2048],['notesUrl','Notes link','url',2048]].map(([field,label,type,maxLength]) => <label key={field} className="block">{label}<input className="mt-2 w-full" type={type} required={field === 'topicName'} maxLength={maxLength} value={values[field] || ''} onChange={event => setValues({ ...values, [field]:event.target.value })} /></label>)}
      <label className="block">Description<textarea className="mt-2 w-full" maxLength={20000} rows={3} value={values.description} onChange={event => setValues({ ...values, description:event.target.value })} /></label>
      <label className="block">Add prerequisite<select aria-label="Add prerequisite" className="mt-2 w-full" value="" onChange={event => { if (event.target.value) setValues({ ...values, prerequisiteTopicIds:[...new Set([...values.prerequisiteTopicIds,event.target.value])] }); }}><option value="">Choose a parent topic</option>{[...choices].filter(([id]) => !values.prerequisiteTopicIds.includes(id)).map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <p className="text-xs text-slate-500">Choose from this page of class topics. Existing prerequisites remain selected when you edit.</p>
      <ul className="space-y-2">{values.prerequisiteTopicIds.map(id => <li className="flex items-center justify-between gap-2" key={id}><span>{choices.get(id) || `Topic ${id}`}</span><Button aria-label={`Remove prerequisite ${choices.get(id) || id}`} onClick={() => setValues({ ...values, prerequisiteTopicIds:values.prerequisiteTopicIds.filter(value => value !== id) })} type="button">×</Button></li>)}</ul>
      <Button variant="primary" type="submit">{selected ? 'Save topic' : 'Add Topic'}</Button><Button type="button" onClick={reset}>Reset</Button>
    </fieldset></form>}
    {selected && <Button disabled={busy || loadingDetail || !detailReady} onClick={() => setDeleting(true)}>Delete topic</Button>}
    {deleting && <section role="alertdialog" aria-label="Delete topic confirmation" className="space-y-3"><p>Delete this topic and its dependency links? This cannot be undone.</p><Button disabled={busy} onClick={() => setDeleting(false)}>Cancel deletion</Button><Button disabled={busy} onClick={() => mutate(true)}>Confirm deletion</Button></section>}
  </aside><section className="studio-canvas"><h2>Topic Dependency Tree</h2><p className="text-sm text-slate-500">Select a topic to view its prerequisites and edit its resources.</p>
    {loadError ? <ErrorState message={loadError} onRetry={() => setRevision(r => r + 1)} /> : !rows ? <LoadingState /> : <><div className="flex flex-wrap gap-2 my-5">{rows.items.map(row => <Button key={row.id} disabled={busy} onClick={() => { setSelected(row.id);setDeleting(false); }} aria-pressed={selected === row.id}>{row.topicName}</Button>)}{!rows.items.length && <p>No topics yet. Add the first topic to begin.</p>}</div><div className="flex gap-2"><Button disabled={!page || busy} onClick={() => setPage(page - 1)}>Previous topics</Button><Button disabled={page + 1 >= rows.totalPages || busy} onClick={() => setPage(page + 1)}>Next topics</Button></div></>}
    {selected && <Graph key={`${selected}:${revision}`} id={selected} search="" />}
  </section></div>;
}
export function TopicStudio() {
  const [params] = useSearchParams();
  const [batch, setBatch] = useState(null), [semester, setSemester] = useState(null), [subject, setSubject] = useState(null), [classRow, setClassRow] = useState(null);
  const classId = params.get('classId') || classRow?.id;
  return <div className="studio-shell"><Link to="/teacher/classes">← Back to classes</Link>{!classId && <div className="grid gap-4 md:grid-cols-2 my-6"><ParentPicker kind="batches" value={batch} onChange={row => { setBatch(row);setSemester(null);setSubject(null);setClassRow(null); }} />{batch && <ParentPicker key={`s-${batch.id}`} kind="semesters" parent={batch.id} value={semester} onChange={row => { setSemester(row);setSubject(null);setClassRow(null); }} />}{semester && <ParentPicker key={`u-${semester.id}`} kind="subjects" parent={semester.id} value={subject} onChange={row => { setSubject(row);setClassRow(null); }} />}{subject && <ParentPicker key={`c-${subject.id}`} kind="classes" parent={subject.id} value={classRow} onChange={setClassRow} />}</div>}{classId ? validId(classId) ? <Studio key={classId} classId={classId} /> : <ErrorState message="Invalid class address. Choose a class again." /> : <p className="my-6">Select a batch, semester, subject and class to manage its topic graph.</p>}</div>;
}
