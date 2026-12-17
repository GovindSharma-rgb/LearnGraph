import { DesignIcon } from './DesignIcon';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { curriculumApi } from '../features/teacher/management/curriculumApi';
import { studentApi, studentError } from '../features/student/studentApi';
import { Button } from './Button';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';

function Picker({ kind, parent, value, onChange, teacher }) {
  const [page, setPage] = useState(0);
  const [state, setState] = useState({ loading:true });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading:true });
    (teacher ? curriculumApi : studentApi).list(kind, parent, page, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data });
    }).catch(error => { if (!controller.signal.aborted) setState({ error:studentError(error) }); });
    return () => controller.abort();
  }, [kind, parent, page, teacher, revision]);
  return <div className="min-w-0 space-y-3"><label className="block font-medium" htmlFor={`academic-${kind}`}>{kind === 'batches' ? 'Academic Batch' : 'Semester'}</label>
    {state.loading ? <LoadingState /> : state.error ? <ErrorState message={state.error} onRetry={() => setRevision(x => x + 1)} /> : <><select id={`academic-${kind}`} className="w-full" value={value?.id || ''} onChange={e => onChange(state.data.items.find(r => r.id === e.target.value) || null)}><option value="">Select {kind === 'batches' ? 'your batch' : 'semester'}</option>{state.data.items.map(row => <option key={row.id} value={row.id}>{row.batchName || `Semester ${row.semesterNumber}`}</option>)}</select>{!state.data.items.length && <p>No {kind} available.</p>}{state.data.totalPages > 1 && <div className="flex gap-2"><Button disabled={!page} onClick={() => { onChange(null); setPage(page - 1); }}>Previous {kind}</Button><Button disabled={page + 1 >= state.data.totalPages} onClick={() => { onChange(null); setPage(page + 1); }}>Next {kind}</Button></div>}</>}
  </div>;
}
export function AcademicSelection({ teacher = false }) {
  const navigate = useNavigate();
  const [batch, setBatch] = useState(null);
  const [semester, setSemester] = useState(null);
  return <section className="academic-selection" aria-labelledby="selection-title"><p className="eyebrow">{teacher ? 'Teacher curriculum setup' : 'Student curriculum explorer'}</p><h1 id="selection-title" aria-label={teacher ? 'Academic setup' : 'Student portal'}>Enter Academic Curriculum Details</h1>
    <div className="selection-card"><div className="selection-steps"><span><b>1</b>Select Batch</span><span><b>2</b>Select Semester</span></div>
    <div className="grid gap-6 md:grid-cols-2"><Picker teacher={teacher} kind="batches" value={batch} onChange={row => { setBatch(row); setSemester(null); }} />{batch ? <Picker key={batch.id} teacher={teacher} kind="semesters" parent={batch.id} value={semester} onChange={setSemester} /> : <div><label className="mb-3 block font-medium" htmlFor="disabled-semester">Semester</label><select disabled id="disabled-semester" className="w-full"><option>Select a batch first</option></select></div>}</div>
    <p className="card-context my-8">{batch ? `${batch.batchName}${semester ? ` · Semester ${semester.semesterNumber}` : ''}` : 'Choose your academic context to explore its subjects and learning paths.'}</p>
    <div className="selection-actions flex flex-wrap justify-between gap-3"><Button onClick={() => { setBatch(null); setSemester(null); }}><DesignIcon frame="6208" name="reset" />Reset Details</Button><Button variant="primary" disabled={!semester} onClick={() => navigate(teacher ? '/teacher/subjects' : `/student/subjects?batchId=${batch.id}&semesterId=${semester.id}`, teacher ? { state: { batch, semester } } : undefined)}>Proceed to Dependency Studio <DesignIcon frame="6208" name="arrow" /></Button></div>
  </div></section>;
}
