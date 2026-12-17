import { TopicStudio } from './TopicStudio';
import { AcademicSelection } from '../../components/AcademicSelection';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RouteShell } from '../../components/RouteShell';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { ParentPicker, ResourceManager, useResourcePage } from './management/ResourceManager';

export function Dashboard() {
  const result = useResourcePage('batches', null, 0);
  return <RouteShell title="Teacher dashboard">
    <p>Manage your batches and the curriculum within each semester.</p>
    {result.loading ? <LoadingState /> : result.error ? <ErrorState message={result.error} onRetry={result.retry} /> : <p className="rounded border p-4">Your batches: <strong>{result.data.totalElements}</strong>{result.data.totalElements === 0 && ' — create your first batch to get started.'}</p>}
    <div className="grid gap-4 sm:grid-cols-2">{[['batches', 'Manage batches'], ['semesters', 'Manage semesters'], ['subjects', 'Manage subjects'], ['classes', 'Manage classes']].map(([path, label]) => <Link className="rounded border p-4" key={path} to={`/teacher/${path}`}>{label}</Link>)}</div>
  </RouteShell>;
}
export function Batches() { return <RouteShell title="Batch management"><ResourceManager kind="batches" /></RouteShell>; }

function AcademicWorkspace({ kind, title }) {
  const { state } = useLocation();
  const [batch, setBatch] = useState(state?.batch || null);
  const [semester, setSemester] = useState(state?.semester || null);
  const [subject, setSubject] = useState(state?.subject || null);
  const parent = kind === 'semesters' ? batch : kind === 'subjects' ? semester : subject;
  return <RouteShell title={kind === 'subjects' ? 'Course Subjects' : kind === 'classes' ? 'Semester Classes' : title} accessibleTitle={title}>
    <details className="curriculum-selection" open={!parent}>
      <summary>{parent ? 'Change curriculum selection' : 'Choose your academic curriculum'}</summary>
    <div className="grid min-w-0 gap-4 md:grid-cols-2">
      <ParentPicker kind="batches" value={batch} onChange={(row) => { setBatch(row); setSemester(null); setSubject(null); }} />
      {batch && kind !== 'semesters' && <ParentPicker key={`semesters-${batch.id}`} kind="semesters" parent={batch.id} value={semester} onChange={(row) => { setSemester(row); setSubject(null); }} />}
      {semester && kind === 'classes' && <ParentPicker key={`subjects-${semester.id}`} kind="subjects" parent={semester.id} value={subject} onChange={setSubject} />}
    </div>
    </details>
    {parent ? <><h2 className="curriculum-context break-words text-sm font-medium">{kind === 'semesters' ? batch.batchName : kind === 'subjects' ? `Semester ${semester.semesterNumber} · ${batch.batchName}` : subject.subjectName}</h2><ResourceManager key={`${kind}-${parent.id}`} kind={kind} parent={parent.id} navigationContext={{ batch, semester }} /></> : <p>Select {kind === 'semesters' ? 'a batch' : kind === 'subjects' ? 'a batch and semester' : 'a batch, semester and subject'} to manage {kind}.</p>}
  </RouteShell>;
}
export function Setup() { return <AcademicSelection teacher />; }
export function Semesters() { return <AcademicWorkspace kind="semesters" title="Semester management" />; }
export function Subjects() { return <AcademicWorkspace kind="subjects" title="Subject management" />; }
export function Classes() { return <AcademicWorkspace kind="classes" title="Class management" />; }
export function Topics() { return <TopicStudio />; }
