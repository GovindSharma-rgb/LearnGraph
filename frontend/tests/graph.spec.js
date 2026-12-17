import { test, expect } from '@playwright/test';
test('directed graph renders an SVG arrow and selecting a prerequisite reveals its resources', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/topics/**', (route) => {
    const request = route.request();
    expect(request.method()).toBe('GET');
    expect(request.headers().authorization).toBeUndefined();
    const nodes = [{ id: '1', topicName: 'Foundations', classId: '8' }, { id: '2', topicName: 'Applications', classId: '8' }];
    if (request.url().endsWith('/2/graph')) return route.fulfill({ json: { targetTopicId: '2', nodes, edges: [{ id: '3', source: '1', target: '2' }], learningOrder: ['1', '2'] } });
    const node = nodes.find((row) => request.url().endsWith('/' + row.id));
    return route.fulfill({ json: { topic: { ...node, description: 'Read about ' + node.topicName, notesUrl: 'https://example.com/notes' } } });
  });
  await page.goto('/student/topic/2/graph');
  await expect(page.locator('.react-flow__edge-path[marker-end]')).toHaveCount(1);
  await page.locator('.react-flow__node[data-id="1"]').click();
  await expect(page.getByText('Read about Foundations')).toBeVisible();
  await expect(page.getByRole('link', { name: /Open notes/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
