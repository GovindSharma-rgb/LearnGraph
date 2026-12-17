import { test, expect } from '@playwright/test';

// Stress the real canvas and native keyboard selectors independently of database fixture size.
test('large graph recovers from a timeout and pages its complete neighborhood on tablet', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const nodes = Array.from({ length: 1000 }, (_, i) => ({ id: String(i + 1), classId: '1', topicName: 'QA topic ' + (i + 1) }));
  const edges = nodes.slice(0, -1).map(n => ({ id: n.id, source: n.id, target: '1000' }));
  let unavailable = true;
  await page.route('**/api/topics/**', async (route) => {
    const req = route.request();
    expect(req.method()).toBe('GET');
    expect(req.headers().authorization).toBeUndefined();
    if (req.url().endsWith('/graph')) {
      if (unavailable) return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { targetTopicId: '1000', nodes, edges, learningOrder: nodes.map(n => n.id) } });
    }
    const topic = nodes.find(n => req.url().endsWith('/' + n.id));
    return route.fulfill({ json: { topic: { ...topic, description: 'Review ' + topic.topicName }, prerequisites: [] } });
  });
  await page.goto('/student/topic/1000/graph');
  await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
  unavailable = false;
  await page.getByRole('button', { name: 'Try again' }).press('Enter');
  await expect(page.locator('.react-flow__edge-path[marker-end]')).toHaveCount(12);
  await expect(page.getByLabel('Select a topic').locator('option')).toHaveCount(1000);
  await page.getByRole('button', { name: 'Next neighbors' }).press('Enter');
  await expect(page.getByText('Page 2 of 84')).toBeVisible();
  await expect(page.locator('.react-flow__node[data-id="13"]')).toBeVisible();
  await page.locator('.react-flow__node[data-id="13"]').click();
  await expect(page.getByText('Review QA topic 13')).toBeVisible();
  await expect(page.getByText('This topic has no prerequisites.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
