// Development navigation only: keep the browser Origin aligned with the backend allowlist.
// Never rewrite API Origin headers or redirect credential-bearing POST requests.
export function canonicalLocalOrigin() {
  return {
    name: 'canonical-local-origin',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== 'GET' || !request.headers.accept?.includes('text/html') ||
            !/^127\.0\.0\.1(?::\d+)?$/.test(request.headers.host || '') ||
            !request.url?.startsWith('/') || request.url.startsWith('/api/')) return next();
        const address = server.httpServer?.address();
        if (!address || typeof address === 'string') return next();
        response.writeHead(302, {
          Location: `http://localhost:${address.port}${request.url}`,
          'Cache-Control': 'no-store',
        });
        response.end();
      });
    },
  };
}
