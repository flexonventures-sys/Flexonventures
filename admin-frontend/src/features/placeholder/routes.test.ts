import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { findRoute, hrefOf, phaseByView, routes, viewLabels } from './routes';

const appDir = join(__dirname, '..', '..', '..', 'app');

/** Route patterns of the files under app/, the way Expo Router names them. */
function routeFiles(dir: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      found.push(...routeFiles(join(dir, entry.name), `${prefix}/${entry.name}`));
      continue;
    }
    const name = entry.name.replace(/\.tsx$/, '');
    if (name === '_layout' || name.startsWith('+')) continue;
    found.push(name === 'index' ? prefix || '/' : `${prefix}/${name}`);
  }
  return found;
}

describe('route manifest', () => {
  it('lists exactly the routes that exist under app/ (plus the /admin redirect)', () => {
    const files = routeFiles(appDir).filter((route) => route !== '/admin');
    expect([...files].sort()).toEqual(routes.map((route) => route.path).sort());
  });

  it('has no duplicate paths', () => {
    const paths = routes.map((route) => route.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('gives every dynamic route a concrete example to link to', () => {
    for (const route of routes) {
      if (route.path.includes('[')) {
        expect(route.example).toBeDefined();
        expect(hrefOf(route)).not.toContain('[');
      } else {
        expect(hrefOf(route)).toBe(route.path);
      }
    }
  });

  it('labels and phases every view', () => {
    for (const route of routes) {
      expect(viewLabels[route.view]).toBeTruthy();
      expect(phaseByView[route.view]).toBeGreaterThan(0);
    }
    expect(findRoute('/play/t/[id]').title).toBe('Tournament');
  });
});
