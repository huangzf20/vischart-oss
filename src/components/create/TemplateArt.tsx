import type { TemplateArtKind } from '../../data/createTemplates';
import styles from './TemplateArt.module.css';

/**
 * Decorative template thumbnail art (fallback when no preview image).
 * Author: Mike
 */

export type TemplateArtModel = {
  accent: string;
  kind: TemplateArtKind;
  metric: string;
  monogram: string;
  title: string;
};

type TemplateArtProps = {
  template: TemplateArtModel;
};

export function TemplateArt({ template }: TemplateArtProps) {
  const style = { '--accent': template.accent } as React.CSSProperties;

  return (
    <div className={`${styles.art} ${styles[template.kind]}`} style={style}>
      <span className={styles.monogram}>{template.monogram}</span>

      {template.kind === 'finance' ? (
        <>
          <div className={styles.financeTrace} />
          <div className={styles.financeBars}>
            <i style={{ height: '46%' }} />
            <i style={{ height: '68%' }} />
            <i style={{ height: '38%' }} />
            <i style={{ height: '82%' }} />
            <i style={{ height: '58%' }} />
            <i style={{ height: '92%' }} />
          </div>
        </>
      ) : null}

      {template.kind === 'chalkboard' ? (
        <>
          <p className={styles.chalkTitle}>{template.title}</p>
          <div className={styles.books}>
            <span />
            <span />
            <span />
          </div>
        </>
      ) : null}

      {template.kind === 'donut' ? (
        <div className={styles.donutRing}>
          <div className={styles.donutHole}>
            <span>{template.metric}</span>
          </div>
        </div>
      ) : null}

      {template.kind === 'growth' ? (
        <div className={styles.growthBars}>
          <i style={{ height: '32%' }} />
          <i style={{ height: '48%' }} />
          <i style={{ height: '40%' }} />
          <i style={{ height: '68%' }} />
          <i style={{ height: '100%' }} />
        </div>
      ) : null}

      {template.kind === 'radial' ? (
        <div className={styles.radialRings}>
          <span className={styles.ring} style={{ width: '78%', height: '78%' }} />
          <span className={styles.ring} style={{ width: '58%', height: '58%' }} />
          <span className={styles.ring} style={{ width: '38%', height: '38%' }} />
          <div className={styles.gaugeArc} />
          <span className={styles.radialCenter}>{template.metric}</span>
        </div>
      ) : null}

      {template.kind !== 'donut' && template.kind !== 'radial' ? (
        <span className={styles.metric}>{template.metric}</span>
      ) : null}
    </div>
  );
}
