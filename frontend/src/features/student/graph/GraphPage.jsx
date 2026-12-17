import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Background, Controls, MarkerType, Position, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { NotFoundPage } from '../../../app/pages';
import { Button } from '../../../components/Button';
import { LoadingState } from '../../../components/LoadingState';
import { ErrorState } from '../../../components/ErrorState';
import { RouteShell } from '../../../components/RouteShell';
import { ResourceLink, usePublicContent } from '../StudentContent';
import { studentApi, studentError, validId } from '../studentApi';
import { buildGraph, graphWindow, GraphFormatError, NEIGHBOR_PAGE_SIZE } from './graphModel';

function graphError(error) {
  if (error instanceof GraphFormatError) return error.message;
  if (error.response?.status === 422) return 'This graph exceeds the server limit of 1,000 topics or 10,000 relationships.';
  if (error.response?.status === 503) return 'The graph service is temporarily unavailable. Please try again.';
  return studentError(error);
}

function Details({ id, search }) {
  const result = usePublicContent('detail:' + id, (signal) => studentApi.topic(id, signal));
  if (result.loading) return <LoadingState message="Loading selected topic…" />;
  if (result.error) return <ErrorState message={result.error} onRetry={result.retry} />;
  const topic = result.data;
  return <section aria-label="Selected topic details" className="space-y-3">
    <h2 className="break-words text-xl font-semibold">{topic.topicName}</h2>
    <p className="whitespace-pre-wrap break-words">{topic.description || 'No description available.'}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <ResourceLink label="Notes" url={topic.notesUrl} />
      <ResourceLink label="Lecture" url={topic.lectureUrl} />
    </div>
    <Link to={`/student/topic/${id}${search}`}>Open topic page</Link>
  </section>;
}

function Canvas({ model, selected, page, select }) {
  const drawing = useMemo(() => {
    const view = graphWindow(model, selected, page);
    const nodes = view.nodes.map((node) => {
      const topic = model.topics.get(node.id);
      const root = node.id === model.target;
      const active = node.id === selected;
      const role = root ? 'Target topic' : 'Prerequisite';
      return {
        ...node, position: { x: node.position.y * 2.5, y: -node.position.x * 0.7 }, sourcePosition: Position.Top, targetPosition: Position.Bottom,
        ariaLabel: role + ': ' + topic.topicName,
        style: { width: 240, borderRadius: 16, padding: 14, border: root ? '2px solid #0a6358' : '1px solid #8b5cf6',
          background: '#fff', color: '#172033', outline: active ? '3px solid #d6e3ff' : undefined },
        data: { label: <><div className="graph-node-heading"><span className="graph-node-icon"><img src={root ? '/figma/1192-8183-6447f.svg' : '/figma/1192-8183-28449.svg'} alt="" /></span><strong title={topic.topicName}>{topic.topicName}</strong></div><small className="graph-node-badge">{role}{active && ' · Selected'}</small></> },
      };
    });
    const edges = view.edges.map((edge) => ({
      ...edge, type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#475569' },
      style: { stroke: '#475569', strokeWidth: 1.6 },
      ariaLabel: model.topics.get(edge.source).topicName + ' is a prerequisite of ' + model.topics.get(edge.target).topicName,
    }));
    return { nodes, edges };
  }, [model, selected, page]);
  return <div role="region" aria-label="Directed prerequisite map" className="h-[clamp(320px,55vh,600px)] min-w-0 overflow-hidden rounded border">
    <ReactFlow key={model.focused ? selected + ':' + page : model.target} nodes={drawing.nodes} edges={drawing.edges}
      onNodeClick={(_, node) => select(node.id)} nodesDraggable={false} nodesConnectable={false}
      deleteKeyCode={null} edgesFocusable={false} fitView fitViewOptions={{ padding: 0.15, maxZoom: 1.3 }}
      minZoom={0.08} maxZoom={2.5} preventScrolling={false}>
      <Background /><Controls position="top-right" showInteractive={false} />
    </ReactFlow>
  </div>;
}

function Explorer({ model, search }) {
  const [selected, setSelected] = useState(model.target);
  const [page, setPage] = useState(0);
  const active = model.topics.get(selected);
  const select = (id) => { setSelected(id); setPage(0); };
  const pages = model.focused ? Math.max(1, Math.ceil((active.before.length + active.after.length) / NEIGHBOR_PAGE_SIZE)) : 1;
  return <div className="min-w-0 space-y-4">
    <p className="break-words">Target: <strong>{model.topics.get(model.target).topicName}</strong> · {model.topics.size} {model.topics.size === 1 ? 'topic' : 'topics'} · {model.edges.length} {model.edges.length === 1 ? 'relationship' : 'relationships'}</p>
    <p>Arrows point from a prerequisite to the topic that uses it.</p>
    {model.focused && <p>Showing immediate neighbors of the selected topic. Use the topic selector to explore the full graph.</p>}
    <Canvas model={model} selected={selected} select={select} page={page} />
    <label className="block">Select a topic
      <select className="mt-1 block w-full rounded border p-2" value={selected} onChange={(e) => select(e.target.value)}>
        {model.order.map((id) => <option key={id} value={id}>{model.topics.get(id).topicName} · #{id}</option>)}
      </select>
    </label>
    {pages > 1 && <nav aria-label="Neighbor pages" className="flex flex-wrap items-center gap-3">
      <Button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous neighbors</Button>
      <span>Page {page + 1} of {pages}</span>
      <Button disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>Next neighbors</Button>
    </nav>}
    {active.before.length ? <label className="block">Go to a direct prerequisite
      <select className="mt-1 block w-full rounded border p-2" value="" onChange={(e) => { if (e.target.value) select(e.target.value); }}>
        <option value="">Choose a prerequisite</option>
        {active.before.map((id) => <option key={id} value={id}>{model.topics.get(id).topicName} · #{id}</option>)}
      </select>
    </label> : <p>This topic has no prerequisites.</p>}
    {selected !== model.target && <Button onClick={() => select(model.target)}>Return to target topic</Button>}
    <Details id={selected} search={selected === model.target ? search : ''} />
  </div>;
}

export function Graph({ id, search }) {
  const result = usePublicContent('graph:' + id, async (signal) => buildGraph(await studentApi.graph(id, signal), id), graphError);
  if (result.loading) return <LoadingState message="Loading prerequisite graph…" />;
  if (result.error) return <ErrorState message={result.error} onRetry={result.retry} />;
  if (!result.data.topics.size) return <p>No topics are available in this graph.</p>;
  return <Explorer key={id} model={result.data} search={search} />;
}

export function Component() {
  const { id } = useParams();
  const { search } = useLocation();
  if (!validId(id)) return <NotFoundPage />;
  return <RouteShell title="Topic Dependency Tree" accessibleTitle="Prerequisite graph">
    <Link to={`/student/topic/${id}${search}`}>Back to topic</Link>
    <Graph id={id} search={search} />
  </RouteShell>;
}
