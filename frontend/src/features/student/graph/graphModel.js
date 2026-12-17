import { validId } from '../studentApi';

export class GraphFormatError extends Error {}
export const NEIGHBOR_PAGE_SIZE = 12;

function requireGraph(condition) {
  if (!condition) throw new GraphFormatError('The prerequisite map could not be read. Please retry.');
}

// Keep IDs as bigint-safe strings. The API provides a deterministic topological order.
export function buildGraph(raw, target) {
  requireGraph(raw?.targetTopicId === target && Array.isArray(raw.nodes) &&
    Array.isArray(raw.edges) && Array.isArray(raw.learningOrder));
  requireGraph(raw.nodes.length <= 1000 && raw.edges.length <= 10000);
  const topics = new Map();
  for (const node of raw.nodes) {
    requireGraph(validId(node.id) && typeof node.topicName === 'string');
    if (!topics.has(node.id)) topics.set(node.id, { ...node, before: [], after: [], depth: 0 });
  }
  const order = [...new Set(raw.learningOrder)];
  requireGraph(order.length === topics.size && order.every((id) => topics.has(id)));
  requireGraph(!topics.size || topics.has(target));
  const index = new Map(order.map((id, i) => [id, i]));
  const edges = new Map();
  for (const { source, target: dependent } of raw.edges) {
    requireGraph(topics.has(source) && topics.has(dependent) && index.get(source) < index.get(dependent));
    const id = source + ':' + dependent;
    if (edges.has(id)) continue;
    edges.set(id, { id, source, target: dependent });
    topics.get(source).after.push(dependent);
    topics.get(dependent).before.push(source);
  }
  const widths = new Map();
  let focused = topics.size > 45 || edges.size > 90;
  for (const id of order) {
    const topic = topics.get(id);
    for (const parent of topic.before) topic.depth = Math.max(topic.depth, topics.get(parent).depth + 1);
    const width = (widths.get(topic.depth) || 0) + 1;
    widths.set(topic.depth, width);
    if (width > 6 || topic.depth > 5) focused = true;
  }
  return { topics, order, edges: [...edges.values()], target, focused };
}

// Dense maps show each relationship at either endpoint without mounting thousands of SVG paths.
export function graphWindow(model, selected, page = 0) {
  const active = model.topics.get(selected);
  const neighbors = [...active.before, ...active.after];
  const pages = model.focused ? Math.max(1, Math.ceil(neighbors.length / NEIGHBOR_PAGE_SIZE)) : 1;
  const visible = new Set([selected, ...neighbors.slice(page * NEIGHBOR_PAGE_SIZE, (page + 1) * NEIGHBOR_PAGE_SIZE)]);
  const ids = model.focused ? model.order.filter((id) => visible.has(id)) : model.order;
  const edges = model.focused ? model.edges.filter((e) => visible.has(e.source) && visible.has(e.target) && (e.source === selected || e.target === selected)) : model.edges;
  const columns = new Map();
  for (const id of ids) {
    const column = model.focused ? (id === selected ? 1 : active.before.includes(id) ? 0 : 2) : model.topics.get(id).depth;
    if (!columns.has(column)) columns.set(column, []);
    columns.get(column).push(id);
  }
  const nodes = [];
  for (const [column, rows] of columns) {
    rows.forEach((id, row) => nodes.push({ id, position: { x: column * 300, y: (row - (rows.length - 1) / 2) * 116 } }));
  }
  return { nodes, edges, pages };
}
