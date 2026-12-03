import type { User as SupabaseUser } from '@supabase/supabase-js';
import { Plus, Search, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AppTopbar } from '../components/navigation/AppTopbar';
import { ProjectCard } from '../components/workspace/ProjectCard';
import { retryGeneration, isGenerationError } from '../lib/generateClient';
import {
  fetchLatestJobForProject,
  fetchLatestJobsForProjects,
  formatGenerationFailure,
  formatGenerationStage,
  isJobStale,
  subscribeJob,
  type GenerationJobRecord,
} from '../lib/generationJobs';
import type { WorkspaceProject } from '../lib/projectCatalog';
import {
  clampListPage,
  DEFAULT_PROJECTS_PAGE_SIZE,
  duplicateProject,
  getProject,
  listProjects,
  trashProject,
} from '../lib/projectStore';
import styles from './ProjectWorkspace.module.css';

type ProjectWorkspaceProps = {
  onCreateBlank: () => void;
  onGoHome: () => void;
  onOpenCharts: () => void;
  onOpenCreate: () => void;
  onOpenProject: (project: WorkspaceProject) => void;
  onProjectTouched?: (project: WorkspaceProject) => void;
  user: SupabaseUser;
};

async function withFailedJobErrors(items: WorkspaceProject[]): Promise<WorkspaceProject[]> {
  const failedIds = items.filter((project) => project.status === 'failed').map((project) => project.id);
  const jobs = await fetchLatestJobsForProjects(failedIds);
  return items.map((project) => {
    const job = jobs.get(project.id);
    return job ? { ...project, generationError: formatGenerationFailure(job) } : project;
  });
}

function applyJobToProject(
  project: WorkspaceProject,
  job: GenerationJobRecord,
): WorkspaceProject {
  if (project.id !== job.projectId) {
    return project;
  }

  if (job.status === 'succeeded') {
    return {
      ...project,
      editedAt: 'Edited just now',
      generationError: undefined,
      generationProgress: 100,
      generationStage: 'done',
      status: 'draft',
    };
  }

  if (job.status === 'failed' || isJobStale(job)) {
    return {
      ...project,
      generationError: formatGenerationFailure(job),
      generationProgress: job.progress,
      generationStage: job.stage,
      status: 'failed',
    };
  }

  return {
    ...project,
    generationError: undefined,
    generationProgress: job.progress,
    generationStage: job.stage,
    status: 'generating',
  };
}

export function ProjectWorkspace({
  onCreateBlank,
  onGoHome,
  onOpenCharts,
  onOpenCreate,
  onOpenProject,
  onProjectTouched,
  user,
}: ProjectWorkspaceProps) {
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<WorkspaceProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<WorkspaceProject | null>(null);
  const subscribedJobsRef = useRef(new Set<string>());
  const pageSize = DEFAULT_PROJECTS_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(queryInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    void listProjects({ page, pageSize, query })
      .then(async (result) => {
        if (cancelled) {
          return;
        }
        const items = await withFailedJobErrors(result.items);
        if (cancelled) {
          return;
        }
        setItems(items);
        setTotal(result.total);
        const nextPage = clampListPage({
          page: result.page,
          pageSize: result.pageSize,
          totalAfter: result.total,
        });
        if (nextPage !== result.page) {
          setPage(nextPage);
        }
      })
      .catch((loadError) => {
        console.error('[ProjectWorkspace] Failed to load projects', { loadError });
        if (!cancelled) {
          setItems([]);
          setTotal(0);
          setError('Could not load projects. Try again.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [page, pageSize, query]);

  const generatingIds = items
    .filter((project) => project.status === 'generating')
    .map((project) => project.id)
    .sort()
    .join(',');

  useEffect(() => {
    if (!generatingIds) {
      return;
    }

    const projectIds = generatingIds.split(',');
    const unsubscribers: Array<() => void> = [];

    for (const projectId of projectIds) {
      void fetchLatestJobForProject(projectId).then((job) => {
        if (!job || subscribedJobsRef.current.has(job.id)) {
          return;
        }

        subscribedJobsRef.current.add(job.id);
        setItems((current) => current.map((project) => applyJobToProject(project, job)));

        unsubscribers.push(
          subscribeJob(job.id, {
            onUpdate: (nextJob) => {
              setItems((current) =>
                current.map((project) => applyJobToProject(project, nextJob)),
              );

              if (nextJob.status === 'succeeded') {
                void getProject(nextJob.projectId).then((fresh) => {
                  if (!fresh) {
                    return;
                  }
                  onProjectTouched?.(fresh);
                  setItems((current) =>
                    current.map((project) =>
                      project.id === fresh.id
                        ? {
                            ...fresh,
                            generationProgress: 100,
                            generationStage: 'done',
                          }
                        : project,
                    ),
                  );
                });
              }
            },
          }),
        );
      });
    }

    return () => {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }
    };
  }, [generatingIds, onProjectTouched]);

  const refreshList = async (nextPage = page) => {
    const result = await listProjects({ page: nextPage, pageSize, query });
    const clamped = clampListPage({
      page: result.page,
      pageSize: result.pageSize,
      totalAfter: result.total,
    });
    if (clamped !== result.page) {
      setPage(clamped);
      return;
    }
    setItems(await withFailedJobErrors(result.items));
    setTotal(result.total);
  };

  const handleRegenerate = async (project: WorkspaceProject) => {
    if (project.status !== 'failed' || busyId) {
      return;
    }
    setBusyId(project.id);
    try {
      await retryGeneration(project.id);
      setItems((current) =>
        current.map((item) =>
          item.id === project.id
            ? {
                ...item,
                editedAt: 'Edited just now',
                generationError: undefined,
                generationProgress: 0,
                generationStage: 'queued',
                status: 'generating',
              }
            : item,
        ),
      );
    } catch (retryError) {
      console.error('[ProjectWorkspace] Failed to regenerate project', {
        projectId: project.id,
        retryError,
      });
      const message = isGenerationError(retryError)
        ? retryError.message
        : 'Could not regenerate this project. Please try again.';
      window.alert(message);
      if (
        isGenerationError(retryError) &&
        retryError.status === 409 &&
        retryError.message.includes('Compose')
      ) {
        onOpenCreate();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (project: WorkspaceProject) => {
    setBusyId(project.id);
    try {
      const copy = await duplicateProject(user.id, project);
      onProjectTouched?.(copy);
      setTotal((current) => current + 1);
      if (page === 1) {
        setItems((current) => [copy, ...current].slice(0, pageSize));
      } else {
        setPage(1);
      }
    } catch (copyError) {
      console.error('[ProjectWorkspace] Failed to copy project', { copyError, projectId: project.id });
      window.alert('Could not copy this project. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (project: WorkspaceProject) => {
    setPendingDelete(null);
    setBusyId(project.id);
    try {
      await trashProject(project.id);
      const nextTotal = Math.max(0, total - 1);
      const nextPage = clampListPage({ page, pageSize, totalAfter: nextTotal });
      if (nextPage !== page) {
        setPage(nextPage);
      } else {
        await refreshList(nextPage);
      }
    } catch (deleteError) {
      console.error('[ProjectWorkspace] Failed to delete project', {
        deleteError,
        projectId: project.id,
      });
      window.alert('Could not delete this project. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const emptyBecauseSearch = !loading && !error && items.length === 0 && query.length > 0;
  const emptyBecauseNone = !loading && !error && items.length === 0 && query.length === 0;

  return (
    <div className={styles.page}>
      {pendingDelete ? (
        <ConfirmDialog
          cancelLabel="Cancel"
          confirmLabel="Delete"
          danger
          message={`Delete “${pendingDelete.name}”?`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void handleDelete(pendingDelete)}
          title="Delete project"
        />
      ) : null}

      <AppTopbar
        activeItem="projects"
        onGoHome={onGoHome}
        onOpenCharts={onOpenCharts}
        onOpenCompose={onOpenCreate}
        onOpenProjects={() => undefined}
        user={user}
      />

      <main className={styles.content}>
        <div className={styles.toolbar}>
          <label className={styles.searchBox}>
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search projects by name"
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Search by name"
              value={queryInput}
            />
          </label>
          <div className={styles.toolbarActions}>
            <button className={styles.secondaryButton} onClick={onCreateBlank} type="button">
              <Plus size={16} />
              Create Blank
            </button>
            <button className={styles.primaryButton} onClick={onOpenCreate} type="button">
              <Sparkles size={16} />
              AI Compose
            </button>
          </div>
        </div>

        {error ? (
          <div className={styles.stateBox}>
            <p>{error}</p>
            <button
              className={styles.secondaryButton}
              onClick={() => {
                void refreshList();
              }}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : null}

        {loading ? <p className={styles.stateBox}>Loading projects…</p> : null}

        {emptyBecauseNone ? (
          <div className={styles.empty}>
            <h1>No projects yet</h1>
            <p>Start from a blank canvas or let AI compose one for you.</p>
            <div className={styles.toolbarActions}>
              <button className={styles.secondaryButton} onClick={onCreateBlank} type="button">
                <Plus size={16} />
                Create Blank
              </button>
              <button className={styles.primaryButton} onClick={onOpenCreate} type="button">
                <Sparkles size={16} />
                AI Compose
              </button>
            </div>
          </div>
        ) : null}

        {emptyBecauseSearch ? (
          <div className={styles.empty}>
            <h1>No matches</h1>
            <p>No projects match “{query}”. Try another name.</p>
          </div>
        ) : null}

        {!loading && !error && items.length > 0 ? (
          <>
            <div className={styles.projectGrid}>
              {items.map((project) => (
                <ProjectCard
                  busy={busyId === project.id}
                  key={project.id}
                  onCopy={
                    project.status === 'failed'
                      ? undefined
                      : () => {
                          void handleCopy(project);
                        }
                  }
                  onDelete={() => {
                    setPendingDelete(project);
                  }}
                  onOpen={() => onOpenProject(project)}
                  onRegenerate={
                    project.status === 'failed'
                      ? () => {
                          void handleRegenerate(project);
                        }
                      : undefined
                  }
                  progressLabel={
                    project.status === 'generating'
                      ? formatGenerationStage(project.generationStage ?? 'queued')
                      : undefined
                  }
                  project={project}
                />
              ))}
            </div>

            {totalPages > 1 ? (
              <nav aria-label="Project pages" className={styles.pagination}>
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                >
                  Previous
                </button>
                <span>
                  Page {page} of {totalPages}
                </span>
                <button
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  type="button"
                >
                  Next
                </button>
              </nav>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
