import { Download } from 'lucide-react';
import { EChartPreview } from '../EChartPreview';

export function EditorPreview() {
  return (
    <section className="editor-card">
      <div className="editor-toolbar">
        <div>
          <span className="traffic blue" />
          <span className="traffic red" />
          <span className="traffic yellow" />
          <span className="traffic green" />
        </div>
        <button>
          <Download size={15} />
          Export
        </button>
      </div>

      <div className="canvas-preview">
        <div className="canvas-page">
          <div className="canvas-copy">
            <p>Executive Summary</p>
            <h3>Revenue grew 28% as search and partner channels accelerated.</h3>
          </div>
          <EChartPreview />
          <div className="insight-strip">
            <span>+28% YoY</span>
            <span>Search leads</span>
            <span>6 slides</span>
          </div>
        </div>
      </div>

      <div className="property-panel">
        <p>Chart properties</p>
        <div className="property-row">
          <span>Theme color</span>
          <div className="swatches">
            <i className="blue" />
            <i className="green" />
            <i className="yellow" />
            <i className="red" />
          </div>
        </div>
        <div className="property-row">
          <span>Legend</span>
          <strong>Top right</strong>
        </div>
      </div>
    </section>
  );
}
