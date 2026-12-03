import { describe, expect, it } from 'vitest';
import { createDefaultCanvasDocument } from './canvasModel';
import {
  clampListPage,
  duplicateProjectName,
  mapProjectRow,
  pageCountFromDocument,
} from './projectStore';

describe('projectStore helpers', () => {
  it('counts slides as pageCount', () => {
    const document = createDefaultCanvasDocument();
    expect(pageCountFromDocument(document)).toBe(1);

    const multi = {
      ...document,
      slides: [
        document.slides[0],
        { ...document.slides[0], id: 'slide-2', name: 'Card 2' },
        { ...document.slides[0], id: 'slide-3', name: 'Card 3' },
      ],
    };
    expect(pageCountFromDocument(multi)).toBe(3);
  });

  it('appends (Copy) to duplicated names', () => {
    expect(duplicateProjectName('Market Pulse')).toBe('Market Pulse (Copy)');
    expect(duplicateProjectName('Market Pulse (Copy)')).toBe('Market Pulse (Copy) (Copy)');
  });

  it('maps page_count and brand selection from project rows', () => {
    const project = mapProjectRow({
      accent: '#4285f4',
      brand_id: 'business',
      brand_kind: 'preset',
      created_at: '2026-07-21T00:00:00.000Z',
      document_path: 'user/p.json',
      edited_at: '2026-07-21T00:00:00.000Z',
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Demo',
      page_count: 4,
      preview_path: null,
      source: 'ai',
      status: 'draft',
      thumbnail: 'market',
      type: 'presentation',
      user_id: '22222222-2222-2222-2222-222222222222',
    });

    expect(project.pageCount).toBe(4);
    expect(project.source).toBe('ai');
    expect(project.brandSelection).toEqual({ kind: 'preset', id: 'business' });
  });

  it('defaults missing page_count to 1 and clears empty brand binding', () => {
    const project = mapProjectRow({
      accent: '#4285f4',
      brand_id: null,
      brand_kind: null,
      created_at: '2026-07-21T00:00:00.000Z',
      document_path: null,
      edited_at: '2026-07-21T00:00:00.000Z',
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Demo',
      page_count: null,
      preview_path: null,
      source: 'blank',
      status: 'draft',
      thumbnail: 'market',
      type: 'poster',
      user_id: '22222222-2222-2222-2222-222222222222',
    });

    expect(project.pageCount).toBe(1);
    expect(project.brandSelection).toBeNull();
  });

  it('clamps list page after trash empties the current page', () => {
    expect(clampListPage({ page: 3, pageSize: 12, totalAfter: 24 })).toBe(2);
    expect(clampListPage({ page: 1, pageSize: 12, totalAfter: 0 })).toBe(1);
    expect(clampListPage({ page: 2, pageSize: 12, totalAfter: 13 })).toBe(2);
  });
});
