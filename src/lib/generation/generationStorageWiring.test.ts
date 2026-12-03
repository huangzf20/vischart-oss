import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function source(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

const generateSource = source('../../../server/api/generate.post.ts');
const regenerateSource = source('../../../server/api/projects/[id]/regenerate.post.ts');
const workflowSource = source('../../workflows/generation.ts');
const artifactsSource = source('./generationArtifacts.ts');
const migrationSource = source(
  '../../../supabase/migrations/202608260001_create_generation_artifacts_bucket.sql',
);
const imageTypesMigrationSource = source(
  '../../../supabase/migrations/202608260005_generation_artifacts_image_types.sql',
);

describe('generation artifact storage wiring', () => {
  it('writes new generate and regenerate inputs to generation-artifacts', () => {
    expect(generateSource).toMatch(
      /const inputPath = buildGenerationInputPath[\s\S]*?\.from\(GENERATION_ARTIFACTS_BUCKET\)[\s\S]*?\.upload\(inputPath/,
    );
    expect(regenerateSource).toContain('findFirstValidGenerationInput({');
    expect(artifactsSource).toMatch(
      /findFirstValidGenerationInput[\s\S]*?GENERATION_ARTIFACTS_BUCKET[\s\S]*?isStorageObjectMissing\(current\.error\)[\s\S]*?CANVAS_DOCUMENTS_BUCKET/,
    );
    expect(regenerateSource).toMatch(
      /const inputPath = buildGenerationInputPath[\s\S]*?\.from\(GENERATION_ARTIFACTS_BUCKET\)[\s\S]*?\.upload\(inputPath/,
    );
  });

  it('keeps workflow inputs and temporary JSON in the artifact bucket and final canvas in documents', () => {
    expect(workflowSource).toMatch(
      /loadGenerateInput[\s\S]*?\.from\(GENERATION_ARTIFACTS_BUCKET\)[\s\S]*?deserializeGenerateInput/,
    );
    expect(workflowSource).toMatch(
      /saveJsonArtifact[\s\S]*?\.from\(GENERATION_ARTIFACTS_BUCKET\)/,
    );
    expect(workflowSource).toContain('saveJsonArtifact(contextPath, context)');
    expect(workflowSource).toContain('saveJsonArtifact(pagePath, { slide, warnings })');
    expect(workflowSource).toContain('buildGenerationDraftPath');
    expect(workflowSource).toMatch(
      /const draft = await reconstructCanvasDraft[\s\S]*?const draftPath = buildGenerationDraftPath[\s\S]*?await saveJsonArtifact\(draftPath, draft\)/,
    );
    expect(workflowSource).toMatch(
      /\.from\(CANVAS_DOCUMENTS_BUCKET\)[\s\S]*?\.upload\(documentPath, JSON\.stringify\(canvasDocument\)/,
    );
  });

  it('stores blueprint and draft byte helpers only in generation-artifacts', () => {
    expect(artifactsSource).toContain('.from(GENERATION_ARTIFACTS_BUCKET)');
    expect(artifactsSource).not.toMatch(/storage\s*\.from\(CANVAS_DOCUMENTS_BUCKET\)/);
    expect(artifactsSource).toContain('buildGenerationBlueprintPath');
    expect(artifactsSource).toContain('buildGenerationDraftPath');
  });

  it('creates a private service-only bucket without client policies', () => {
    expect(migrationSource).toContain("'generation-artifacts'");
    expect(migrationSource).toContain("array['application/json', 'image/png']");
    expect(imageTypesMigrationSource).toContain("'image/jpeg'");
    expect(imageTypesMigrationSource).toContain("'image/webp'");
    expect(imageTypesMigrationSource).toContain("'image/svg+xml'");
    expect(migrationSource).toMatch(/\bfalse,\s*\n\s*52428800,/);
    expect(migrationSource).not.toMatch(/\bcreate\s+policy\b/i);
  });
});
