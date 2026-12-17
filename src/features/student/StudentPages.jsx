import { AcademicSelection } from '../../components/AcademicSelection';
import { useState } from 'react';
import { ResourceLink, usePublicContent } from './StudentContent';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { RouteShell } from '../../components/RouteShell';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { Button } from '../../components/Button';
import { NotFoundPage } from '../../app/pages';
import { studentApi, validId } from './studentApi';

const levels = ['batchId', 'semesterId', 'subjectId', 'classId'];
function address(path, context = {}) {
  const query = new URLSearchParams(Object.entries(context).filter(([key, value]) => levels.includes(key) && validId(value)));
  return path + (query.size ? `?${query}` : '');
}
function contextFrom(params) { return Object.fromEntries(levels.filter((key) => params.has(key)).map((key) => [key, params.get(key)])); }
export function StudentBreadcrumbs({ context, current }) {
  return <nav aria-label="Curriculum breadcrumb"><ol className="flex flex-wrap gap-2 text-sm">
    <li><Link to="/student/curriculum">Batches</Link></li>
    {context.batchId && <li><span aria-hidden="true">/ </span><Link to={address('/student/curriculum', { batchId: context.batchId })}>Semesters</Link></li>}
    {context.semesterId && <li><span aria-hidden="true">/ </span><Link to={address('/student/subjects', { batchId: context.batchId, semesterId: context.semesterId })}>Subjects</Link></li>}
    {context.subjectId && <li><span aria-hidden="true">/ </span><Link to={address('/student/classes', { batchId: context.batchId, semesterId: context.semesterId, subjectId: context.subjectId })}>Classes</Link></li>}
    {context.classId && <li><span aria-hidden="true">/ </span><Link to={address('/student/topics', context)}>Topics</Link></li>}
    <li aria-current="page"><span aria-hidden="true">/ </span>{current}</li>
  </ol></nav>;
}
const lists = {
  batches: { label: 'batches', title: (r) => r.batchName, href: (r) => address('/student/curriculum', { batchId: r.id }) },
  semesters: { label: 'semesters', title: (r) => `Semester ${r.semesterNumber}`, href: (r, c) => address('/student/subjects', { batchId: c.batchId, semesterId: r.id }) },
  subjects: { label: 'subjects', title: (r) => `${r.subjectName} (${r.subjectCode})`, href: (r, c) => address('/student/classes', { batchId: c.batchId, semesterId: c.semesterId, subjectId: r.id }) },
  classes: { label: 'classes', title: (r) => r.className, href: (r, c) => address('/student/topics', { ...c, classId: r.id }) },
  topics: { label: 'topics', title: (r) => r.topicName, href: (r, c) => address(`/student/topic/${r.id}`, c) },
};
function PublicList({ kind, parent, context, page }) {
  const [params, setParams] = useSearchParams();
  const result = usePublicContent(`${kind}:${parent || ''}:${page}`, (signal) => studentApi.list(kind, parent, page, signal));
  const definition = lists[kind];
  const [search, setSearch] = useState('');
  if (result.loading) return <LoadingState message={`Loading ${kind}…`} />;
  if (result.error) return <ErrorState message={result.error} onRetry={result.retry} />;
  const data = result.data;
  function changePage(next) { const query = new URLSearchParams(params); query.set('page', String(next)); setParams(query); }
  return <>
    <h2 className="text-lg font-semibold">Choose from available {definition.label}</h2><label className="block">Search {kind} on this page<input type="search" className="resource-search" value={search} placeholder={`Search ${kind}…`} onChange={event => setSearch(event.target.value)} /></label>
    {data.items.length === 0 ? <p>No {definition.label} available on this page.</p> : <ul className="resource-grid">
      {data.items.filter(row => definition.title(row).toLowerCase().includes(search.toLowerCase())).map((row) => <li key={row.id} className="resource-card"><span className="card-tag">{row.subjectCode || kind}</span><h3><Link className="block break-words py-2 font-semibold" to={definition.href(row, context)}>{definition.title(row)}</Link></h3><p className="card-context">{kind === 'classes' ? 'Explore topics and their prerequisites' : 'Explore the available curriculum'}</p><div className="card-footer"><Link to={definition.href(row, context)}>Explore →</Link></div></li>)}
    </ul>}
    {search && data.items.length > 0 && !data.items.some(row => definition.title(row).toLowerCase().includes(search.toLowerCase())) && <p role="status">No matching {kind} on this page.</p>}
    <nav aria-label={`${kind} pagination`} className="flex flex-wrap items-center gap-3">
      <Button disabled={page === 0} onClick={() => changePage(page - 1)}>Previous page</Button>
      <span>{data.totalElements} records · Page {page + 1}{data.totalPages > 0 && ` of ${data.totalPages}`}</span>
      <Button disabled={page + 1 >= data.totalPages} onClick={() => changePage(page + 1)}>Next page</Button>
      {page > 0 && data.items.length === 0 && <Button onClick={() => changePage(0)}>First page</Button>}
    </nav>
  </>;
}
function BrowsePage({ title, kind, parentKey }) {
  const [params] = useSearchParams();
  const context = contextFrom(params);
  const rawPage = params.get('page') ?? '0';
  if (Object.values(context).some((value) => !validId(value)) || !/^\d+$/.test(rawPage) || Number(rawPage) > 107374182) return <NotFoundPage />;
  const parent = parentKey ? context[parentKey] : null;
  return <RouteShell title={kind === 'subjects' ? 'Course Topics & Curriculum' : kind === 'classes' ? 'Semester Classes' : title} accessibleTitle={title}>
    <StudentBreadcrumbs context={context} current={title} />
    <p>Explore the curriculum freely. No student account is required.</p>
    {parentKey && !parent ? <p>Select a batch and follow its curriculum to view {kind}. <Link to="/student">Browse batches</Link></p> : <PublicList kind={kind} parent={parent} context={context} page={Number(rawPage)} />}
  </RouteShell>;
}
export function StudentHome() { const [params] = useSearchParams(); return params.size ? <BrowsePage title="Student portal" kind="batches" /> : <><AcademicSelection /><p className="text-center mb-12"><Link to="/student/curriculum">Browse all batches</Link></p></>; }
export function Curriculum() {
  const [params] = useSearchParams();
  return <BrowsePage title="Academic curriculum" kind={params.has('batchId') ? 'semesters' : 'batches'} parentKey={params.has('batchId') ? 'batchId' : null} />;
}
export function Subjects() { return <BrowsePage title="Student subjects" kind="subjects" parentKey="semesterId" />; }
export function Classes() { return <BrowsePage title="Student classes" kind="classes" parentKey="subjectId" />; }
export function Topics() { return <BrowsePage title="Class topics" kind="topics" parentKey="classId" />; }
function TopicContent({ id }) {
  const { search } = useLocation();
  const result = usePublicContent(`topic:${id}`, (signal) => studentApi.topic(id, signal));
  if (result.loading) return <LoadingState message="Loading topic…" />;
  if (result.error) return <ErrorState message={result.error} onRetry={result.retry} />;
  const topic = result.data;
  return <article className="min-w-0 space-y-4">
    <h2 className="break-words text-xl font-semibold">{topic.topicName}</h2>
    <p className="whitespace-pre-wrap break-words">{topic.description || 'No description available.'}</p>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2"><ResourceLink label="Notes" url={topic.notesUrl} /><ResourceLink label="Lecture" url={topic.lectureUrl} /></div>
    <p><Link to={`/student/topic/${id}/graph${search}`}>Explore prerequisite graph</Link></p>
    <Link to={address('/student/topics', { classId: topic.classId })}>View all topics in this class</Link>
  </article>;
}
export function Topic() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const context = contextFrom(params);
  if (!validId(id) || Object.values(context).some((value) => !validId(value))) return <NotFoundPage />;
  return <RouteShell title="Topic details"><StudentBreadcrumbs context={context} current="Topic details" /><TopicContent id={id} /></RouteShell>;
}
