import { Database, Image, Star } from 'lucide-react';
import { assets, resources } from '../../data/workspaceContent';
import { SectionHeader } from './SectionHeader';

export function AssetPanel() {
  return (
    <section className="asset-stack">
      <SectionHeader icon={Image} title="Public Assets" />
      <div className="asset-grid">
        {assets.map((asset) => (
          <article className="asset-card" key={asset.title}>
            <div style={{ '--asset': asset.color } as React.CSSProperties} />
            <strong>{asset.title}</strong>
            <small>{asset.tag}</small>
          </article>
        ))}
      </div>

      <SectionHeader icon={Database} title="My Resources" />
      <div className="resource-list">
        {resources.map((resource) => {
          const Icon = resource.icon;
          return (
            <article className="resource-row" key={resource.title}>
              <div>
                <Icon size={17} />
              </div>
              <span>
                <strong>{resource.title}</strong>
                <small>{resource.type}</small>
              </span>
              <em>{resource.count}</em>
            </article>
          );
        })}
      </div>

      <article className="trust-card">
        <Star size={18} />
        <strong>Commercial-safe imagery</strong>
        <p>Public assets keep source and license metadata for export checks.</p>
      </article>
    </section>
  );
}
