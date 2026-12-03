import type { LayoutArchetype } from './layoutArchetypes';
import type { CanvasDocument, ChartKind } from '../canvasModel';
import type {
  BrandChartFonts,
  BrandFont,
  BrandGuidelines,
} from '../brandModel';
import type { ProjectType, WorkspaceProject } from '../projectCatalog';

export type GenerationErrorCode =
  | 'CHART_RESOLUTION_FAILED'
  | 'FILE_TOO_LARGE'
  | 'GENERATION_FAILED'
  | 'IMAGE_FAILED'
  | 'INPUT_TOO_LARGE'
  | 'LLM_FAILED'
  | 'NO_INPUT'
  | 'PARSE_FAILED'
  | 'UNSUPPORTED_FILE_TYPE';

export type ColumnType = 'boolean' | 'date' | 'number' | 'string' | 'unknown';

export type DatasetColumn = {
  name: string;
  type: ColumnType;
  sampleValues: (string | number)[];
  nullRate: number;
};

export type Dataset = {
  columns: DatasetColumn[];
  id: string;
  kind: 'json' | 'spreadsheet' | 'text';
  rowCount: number;
  rows: Record<string, string | number | null>[];
  sourceName: string;
};

export type TextArtifact = {
  content: string;
  id: string;
  sourceName: string;
};

export type DataProfile = {
  datasets: Array<{
    columns: DatasetColumn[];
    name: string;
    numericSummaries: Array<{
      column: string;
      max: number;
      mean: number;
      min: number;
    }>;
    rowCount: number;
    rows: Record<string, string | number | null>[];
    rowsTruncated: boolean;
    suggestedAngles: string[];
  }>;
  hasRealData: boolean;
  textArtifacts: Array<{ name: string; preview: string }>;
};

export type ChartDataSource =
  | {
      aggregation: 'avg' | 'count' | 'none' | 'sum';
      datasetIndex: number;
      dimensionColumn: string;
      kind: 'dataset';
      metricColumn: string;
      topN?: number;
    }
  | {
      data: Array<{ label: string; value: number }>;
      kind: 'inline';
    };

// ---------------------------------------------------------------------------
// Stage 1 — page data blocks (1D / 2D / 3D)
// ---------------------------------------------------------------------------

/** 一维：单指标 { name, value } */
export type PageScalarData = {
  name: string;
  value: string | number;
};

/** 二维：xAxis + number[][] */
export type PageTwoDimData = {
  xAxis: string[];
  series: number[][];
};

/** 三维：xAxis + named series */
export type PageThreeDimData = {
  xAxis: string[];
  series: Array<{ name: string; data: number[] }>;
};

export type PageDataItem = PageScalarData | PageTwoDimData | PageThreeDimData;

export type CreationPagePlan = {
  /** 1-based page number */
  page: number;
  /** Data blocks for this page — scalar, 2D, or 3D */
  data: PageDataItem[];
  /** Theme / design direction prompt for this page */
  prompt: string;
  /** 2-4 sentences describing what this page says; drives title and body copy. */
  description?: string;
  /** Derived labels for UI and fallback layouts */
  name?: string;
  headline?: string;
  subheadline?: string;
  coreMessage?: string;
  /** Composition archetype for the blueprint; filled by normalizeCreationPlan. */
  layout?: LayoutArchetype;
};

export type CreationPlan = {
  pages: CreationPagePlan[];
  projectName: string;
  projectType: ProjectType;
};

export type BrandPromptPayload = {
  name: string;
  guidelines: BrandGuidelines;
  /** CSS font-family value for the brand default face (same as ResolvedBrand.defaultFont.value). */
  defaultFontFamily: string | null;
  brandColors: string[];
  chartExtensionColors: string[];
  chartFonts: BrandChartFonts;
  textColor: string | null;
  shapeColor: string | null;
  mapAreaColor: string | null;
  mapBorderColor: string | null;
  /** Uploaded (and other) faces needed to embed fonts on the generated canvas. */
  fonts: BrandFont[];
};

export type GenerateInput = {
  artboard?: { height: number; width: number };
  aspectRatio: string;
  brand?: BrandPromptPayload;
  /** Bound onto the created project row (independent of prompt payload). */
  brandId?: string;
  brandKind?: 'custom' | 'preset';
  files: Array<{ buffer: Buffer; name: string }>;
  languageId: string;
  languageLabel: string;
  pageCount: number | 'auto';
  prompt: string;
  styleId?: string;
  templateId?: string;
};

export type GenerateMeta = {
  generationId: string;
  templateId?: string;
  warnings: string[];
};

export type GenerateResult = {
  canvasDocument: CanvasDocument;
  meta: GenerateMeta;
  project: WorkspaceProject;
};

export type GenerationProgress = {
  progress: number;
  stage: string;
};

export type GenerationJobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed';

export type StartGenerationResult = {
  jobId: string;
  projectId: string;
  runId?: string;
};
