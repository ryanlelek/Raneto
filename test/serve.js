// Test servers for supertest, listening on 127.0.0.1
//
// Given an app, supertest starts a server on every address but sends its
// requests to 127.0.0.1. Where another program holds the same port on
// 127.0.0.1 (on macOS, podman's gvproxy for one), that program gets the
// request and the test fails at random, often with "Parse Error: Expected
// HTTP/". A server listening on 127.0.0.1 itself can't share a port that way.
import http from 'node:http';

const servers = new Map();

// The app's test server, started on first use: pass it to supertest in place
// of the app
export function serve(app) {
  if (!servers.has(app)) {
    const server = http.createServer(app);
    servers.set(
      app,
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server));
      }),
    );
  }
  return servers.get(app);
}

// Closes every test server; run after each test
export async function closeServers() {
  const started = [...servers.values()];
  servers.clear();
  await Promise.all(
    started.map(async (listening) => {
      const server = await listening;
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }),
  );
}
