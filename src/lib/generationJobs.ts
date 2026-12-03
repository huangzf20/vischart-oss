import type { RealtimeChannel } from '@supabase/supabase-js';
import { refreshCredits } from './creditsStore';
import type { GenerationJobStatus } from './generation/types';
import { supabase } from './supabase';

/** Jobs stuck past this are treated as failed on the client. Author: Mike */
export const STALE_JOB_MS = 6 * 60 * 1000;
const POLL_INTERVAL_MS = 5000;
const JOB_SELECT =
  'id, project_id, status, stage, progress, warnings, error_code, error_message, created_at, updated_at';
const FAILURE_MESSAGE_MAX = 160;

export type GenerationJobRecord = {
  createdAt: string;
  errorCode: string | null;
  errorMessage: string | null;
  id: string;
  progress: number;
  projectId: string;
  stage: string;
  status: GenerationJobStatus;
  updatedAt: string;
  warnings: string[];
};

type JobRow = {
  created_at: string;
  error_code: string | null;
  error_message: string | null;
  id: string;
  progress: number;
  project_id: string;
  stage: string;
  status: GenerationJobStatus;
  updated_at: string;
  warnings: unknown;
};

function mapJobRow(row: JobRow): GenerationJobRecord {
  const warnings = Array.isArray(row.warnings)
    ? row.warnings.filter((item): item is string => typeof item === 'string')
    : [];

  return {
    createdAt: row.created_at,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    id: row.id,
    progress: row.progress,
    projectId: row.project_id,
    stage: row.stage,
    status: row.status,
    updatedAt: row.updated_at,
    warnings,
  };
}

export function isJobTerminal(status: GenerationJobStatus): boolean {
  return status === 'succeeded' || status === 'failed';
}

export function isJobStale(job: Pick<GenerationJobRecord, 'createdAt' | 'status'>): boolean {
  if (isJobTerminal(job.status)) {
    return false;
  }
  const started = Date.parse(job.createdAt);
  if (Number.isNaN(started)) {
    return false;
  }
  return Date.now() - started > STALE_JOB_MS;
}

export function formatGenerationFailure(
  job: Pick<GenerationJobRecord, 'createdAt' | 'errorMessage' | 'status'>,
): string {
  const raw = job.errorMessage?.replace(/\s+/g, ' ').trim();
  if (raw) {
    return raw.length > FAILURE_MESSAGE_MAX ? `${raw.slice(0, FAILURE_MESSAGE_MAX - 1)}…` : raw;
  }
  if (isJobStale(job)) {
    return 'Generation stalled. You can try again.';
  }
  return 'Generation failed.';
}

export function formatGenerationStage(stage: string): string {
  if (stage.startsWith('page_')) {
    const match = /^page_(\d+)_of_(\d+)$/.exec(stage);
    if (match) {
      return `Generating page ${match[1]} of ${match[2]}…`;
    }
  }

  switch (stage) {
    case 'queued':
      return 'Queued…';
    case 'ingesting':
      return 'Reading your data…';
    case 'planning':
      return 'Planning the story…';
    case 'generating_blueprints':
      return 'Designing page blueprints…';
    case 'reconstructing_layouts':
      return 'Rebuilding editable layouts…';
    case 'generating_layouts':
      return 'Designing page layouts…';
    case 'generating_assets':
      return 'Generating visual assets…';
    case 'composing':
      return 'Composing the canvas…';
    case 'done':
      return 'Finishing up…';
    case 'failed':
      return 'Generation failed';
    default:
      return 'Generating…';
  }
}

async function fetchJobById(jobId: string): Promise<GenerationJobRecord | null> {
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from('generation_jobs')
    .select(JOB_SELECT)
    .eq('id', jobId)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error('[generationJobs] Failed to fetch job', { jobId, error });
    }
    return null;
  }

  return mapJobRow(data as JobRow);
}

export async function fetchActiveJobs(): Promise<GenerationJobRecord[]> {
  if (!supabase) {
    return [];
  }

  const { data, error } = await supabase
    .from('generation_jobs')
    .select(JOB_SELECT)
    .in('status', ['queued', 'running'])
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[generationJobs] Failed to fetch active jobs', { error });
    return [];
  }

  return (data as JobRow[]).map(mapJobRow);
}

export async function fetchLatestJobForProject(
  projectId: string,
): Promise<GenerationJobRecord | null> {
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from('generation_jobs')
    .select(JOB_SELECT)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error('[generationJobs] Failed to fetch project job', { projectId, error });
    }
    return null;
  }

  return mapJobRow(data as JobRow);
}

export async function fetchLatestJobsForProjects(
  projectIds: string[],
): Promise<Map<string, GenerationJobRecord>> {
  const uniqueIds = [...new Set(projectIds.filter(Boolean))];
  const jobs = new Map<string, GenerationJobRecord>();
  if (!supabase || uniqueIds.length === 0) {
    return jobs;
  }

  const { data, error } = await supabase
    .from('generation_jobs')
    .select(JOB_SELECT)
    .in('project_id', uniqueIds)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[generationJobs] Failed to fetch project jobs', { error, projectIds: uniqueIds });
    return jobs;
  }

  for (const row of (data as JobRow[] | null) ?? []) {
    if (!jobs.has(row.project_id)) {
      jobs.set(row.project_id, mapJobRow(row));
    }
  }

  return jobs;
}

export type SubscribeJobOptions = {
  onUpdate: (job: GenerationJobRecord) => void;
  pollIntervalMs?: number;
};

/**
 * Subscribe to a generation job via Realtime with polling fallback.
 * Returns an unsubscribe function.
 */
export function subscribeJob(jobId: string, options: SubscribeJobOptions): () => void {
  let channel: RealtimeChannel | null = null;
  let pollTimer: number | undefined;
  let stopped = false;

  const emit = (job: GenerationJobRecord) => {
    if (stopped) {
      return;
    }
    options.onUpdate(job);
    if (isJobTerminal(job.status) || isJobStale(job)) {
      // The workflow settles the compose reservation as it finishes.
      void refreshCredits();
      stop();
    }
  };

  const poll = async () => {
    const job = await fetchJobById(jobId);
    if (job) {
      emit(job);
    }
  };

  const stop = () => {
    stopped = true;
    if (pollTimer !== undefined) {
      window.clearInterval(pollTimer);
      pollTimer = undefined;
    }
    if (channel && supabase) {
      void supabase.removeChannel(channel);
      channel = null;
    }
  };

  void poll();
  pollTimer = window.setInterval(() => {
    void poll();
  }, options.pollIntervalMs ?? POLL_INTERVAL_MS);

  if (supabase) {
    channel = supabase
      .channel(`generation_job:${jobId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'generation_jobs',
          filter: `id=eq.${jobId}`,
        },
        (payload) => {
          if (payload.new && typeof payload.new === 'object') {
            emit(mapJobRow(payload.new as JobRow));
          }
        },
      )
      .subscribe();
  }

  return stop;
}
