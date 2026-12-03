# VisChart

**[Open the free canvas online](https://vischart.com/)**

A browser-based editor for building charts, geographic visualizations, data posters, and slide decks. Charts, text, shapes, and images are separate layers in a multi-page canvas document.

## Screenshots

![Canvas editor showing a sample quarterly report with bar and donut charts](docs/screenshots/canvas-editor.png)

| Chart data editor | Geographic visualization |
| --- | --- |
| ![Spreadsheet-style chart data editor with a grouped bar chart preview](docs/screenshots/chart-data.png) | ![World map shaded by active projects across sample markets](docs/screenshots/geographic-map.png) |

## Features

- **Charts and data editing.** Build bar, line, scatter, heatmap, treemap, and other charts. Enter data in the chart table or paste cells from a spreadsheet, then customize series, axes, labels, and colors.
- **Geographic visualization.** Create world and regional maps with region fills, markers, pie overlays, or connecting lines. Map charts load GeoJSON boundaries on demand.
- **Canvas editing.** Arrange layers across multiple pages, align and resize elements, and reuse templates, fonts, and brand colors.
- **Export and sharing.** Download PNG or JPEG images and PowerPoint decks, or share a saved project with a view-only link.
- **AI-assisted composition.** Use a brief and data files such as CSV, TSV, XLSX, or JSON to generate editable layouts. AI tools also assist with chart setup, text rewriting, and image generation and editing.

## Architecture

| Component | Implementation |
| --- | --- |
| Editor | React, TypeScript, and Vite. The [canvas document model](src/lib/canvasModel.ts) stores each page and its layers. |
| Charts and maps | Apache ECharts renders [chart options](src/lib/chartOptions.ts). The [map loader](src/lib/geoMaps.ts) registers GeoJSON from [`public/maps`](public/maps) as needed. |
| Export | The [export pipeline](src/lib/canvasExport.ts) renders images with the browser Canvas API and builds `.pptx` files with PptxGenJS. Charts are embedded as images in PowerPoint. |
| API and persistence | [Nitro API routes](server/api) handle server-side operations. Supabase provides authentication, PostgreSQL storage for projects and jobs, and object storage for assets. |
| AI generation | The Vercel AI SDK calls models through AI Gateway. The [background workflow](src/workflows/generation.ts) plans the document, generates pages in parallel, and saves the assembled canvas. |

## Local development

From the repository root, run the following with Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To enable sign-in, saved projects, or AI features, copy [env.example](env.example) to `.env.local`, supply credentials for your own services, and restart the dev server. Follow the [Supabase setup guide](supabase/README.md) for migrations and authentication.

- `npm test` runs the Vitest suite.
- `npm run build` type-checks and builds the app, then prerenders the public pages.

## AI usage on self-hosted instances

AI features use the provider credentials configured by the operator. The app tracks each account's AI usage in credits. Administrators can allocate more credits in [Supabase](supabase/README.md#ai-usage-credits).

## License

The source code is licensed under the [GNU General Public License v3.0 only](LICENSE) (`GPL-3.0-only`). See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled assets and map data.
