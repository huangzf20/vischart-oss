import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { WorkspaceProject } from './projectCatalog';
import { upsertWorkspaceProject } from './upsertWorkspaceProject';

const sample: WorkspaceProject = {
  id: 'proj-1',
  name: 'Remote Project',
  type: 'poster',
  status: 'draft',
  source: 'ai',
  editedAt: 'Edited just now',
  accent: '#4285f4',
  thumbnail: 'market',
  pageCount: 2,
};

describe('upsertWorkspaceProject', () => {
  it('prepends a project that is not yet in the list', () => {
    const existing: WorkspaceProject = { ...sample, id: 'other', name: 'Other' };
    expect(upsertWorkspaceProject([existing], sample)).toEqual([sample, existing]);
  });

  it('replaces an existing project with the same id and moves it to the front', () => {
    const stale = { ...sample, name: 'Stale' };
    const other: WorkspaceProject = { ...sample, id: 'other', name: 'Other' };
    const fresh = { ...sample, name: 'Fresh' };
    expect(upsertWorkspaceProject([other, stale], fresh)).toEqual([fresh, other]);
  });
});

describe('App openProject registration', () => {
  it('registers the opened project into local state before navigating to canvas', () => {
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSource).toContain('upsertWorkspaceProject');
    expect(appSource).toMatch(
      /const openProject[\s\S]*setProjects\(\(current\) => upsertWorkspaceProject\(current, project\)\)[\s\S]*navigate\(getCanvasProjectPath\(project\.id\)\)/,
    );
  });

  it('sends canvas back to the projects list, not home', () => {
    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appSource).toMatch(
      /<CanvasPage[\s\S]*onBack=\{\(\) => navigate\(PROJECTS_ROUTE\)\}/,
    );
  });
});
