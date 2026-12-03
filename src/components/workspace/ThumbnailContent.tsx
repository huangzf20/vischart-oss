import type { WorkspaceProject } from '../../lib/projectCatalog';

type ThumbnailContentProps = {
  project: WorkspaceProject;
};

export function ThumbnailContent({ project }: ThumbnailContentProps) {
  if (project.type === 'presentation') {
    return (
      <>
        <div className="slide-stack">
          <span />
          <span />
          <span />
        </div>
        <div className="mini-bars">
          <i />
          <i />
          <i />
          <i />
        </div>
      </>
    );
  }

  return (
    <>
      <div className="poster-title" />
      <div className="poster-chart">
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="poster-lines">
        <span />
        <span />
      </div>
    </>
  );
}
