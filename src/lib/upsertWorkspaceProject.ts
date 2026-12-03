import type { WorkspaceProject } from './projectCatalog';

/** Insert or replace a project and move it to the front of the workspace list. */
export function upsertWorkspaceProject(
  projects: WorkspaceProject[],
  project: WorkspaceProject,
): WorkspaceProject[] {
  return [project, ...projects.filter((item) => item.id !== project.id)];
}
