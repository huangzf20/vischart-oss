import type { User } from '@supabase/supabase-js';
import {
  ArrowRight,
  BarChart3,
  Database,
  Image,
  LayoutTemplate,
  Mail,
  Map,
  Sparkles,
  Type,
} from 'lucide-react';
import { WorldMapOutline } from '../components/home/WorldMapOutline';
import { AppTopbar } from '../components/navigation/AppTopbar';
import { CONTENT_REPORT_ROUTE, PRICING_ROUTE, PRIVACY_ROUTE, TERMS_ROUTE } from '../lib/appRoutes';
import {
  SITE_ANSWER_FIRST,
  SITE_COMPARISON_ROWS,
  SITE_FAQS,
  SITE_NAME,
  SITE_STATS,
  SITE_SUPPORT_EMAIL,
} from '../lib/siteMeta';
import styles from './HomePage.module.css';

type HomePageProps = {
  onOpenCanvas: () => void;
  onOpenCharts: () => void;
  onOpenCompose: () => void;
  onOpenProjects: () => void;
  onSignIn: () => void;
  user: User | null;
};

const chartBars = [42, 70, 54, 88, 66, 96];

export function HomePage({
  onOpenCanvas,
  onOpenCharts,
  onOpenCompose,
  onOpenProjects,
  onSignIn,
  user,
}: HomePageProps) {
  return (
    <div className={styles.page} data-homepage>
      <AppTopbar
        onGoHome={() => window.scrollTo({ behavior: 'smooth', top: 0 })}
        onOpenCharts={onOpenCharts}
        onOpenCompose={onOpenCompose}
        onOpenProjects={onOpenProjects}
        onSignIn={onSignIn}
        user={user}
      />

      <main>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.kicker}>
              <span />
              Free data visualization canvas
            </p>
            <h1>
              Turn Data
              <br />
              into <em>Stories</em>
            </h1>
            <p className={styles.heroDescription} data-seo-answer>
              {SITE_ANSWER_FIRST}
            </p>
            <div className={styles.heroActions}>
              <button className={styles.primaryAction} onClick={onOpenCanvas} type="button">
                Open the free canvas
                <ArrowRight size={18} />
              </button>
              <button className={styles.secondaryAction} onClick={onOpenCompose} type="button">
                <Sparkles size={17} />
                Generate with AI
              </button>
            </div>
            <p className={styles.pricingNote}>
              The canvas is completely free. <a href={PRICING_ROUTE}>AI features are paid. See pricing</a>
            </p>
            <ul className={styles.statRow} aria-label="Product highlights">
              {SITE_STATS.map((stat) => (
                <li key={stat.label}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className={styles.heroVisual}
            aria-label="Dataset transforming into a chart poster and map for data storytelling"
          >
            <div className={styles.sourceCard}>
              <div className={styles.sourceHeader}>
                <Database size={14} />
                <span>campaign.csv</span>
                <small>24 rows</small>
              </div>
              <div className={styles.dataGrid}>
                <span>CHANNEL</span><span>REACH</span>
                <strong>Social</strong><strong>84.2k</strong>
                <strong>Search</strong><strong>61.8k</strong>
                <strong>Email</strong><strong>37.4k</strong>
              </div>
            </div>

            <svg
              aria-hidden="true"
              className={styles.storyline}
              preserveAspectRatio="none"
              viewBox="0 0 520 210"
            >
              <path className={styles.storylineGhost} d="M10 164 C110 164 90 65 190 92 S300 192 370 108 S440 28 510 48" />
              <path className={styles.storylineInk} d="M10 164 C110 164 90 65 190 92 S300 192 370 108 S440 28 510 48" />
              <circle cx="190" cy="92" r="6" />
              <circle cx="370" cy="108" r="6" />
            </svg>

            <div className={styles.posterCard}>
              <div className={styles.posterMeta}>
                <span>2026 / GROWTH STORY</span>
                <span>01</span>
              </div>
              <h2>Where attention became action.</h2>
              <p>Campaign reach by channel</p>
              <div className={styles.posterChart}>
                {chartBars.map((height, index) => (
                  <span key={height} style={{ '--bar-height': `${height}%`, '--bar-index': index } as React.CSSProperties} />
                ))}
              </div>
              <div className={styles.posterFooter}>
                <strong>+38%</strong>
                <span>conversion lift</span>
              </div>
            </div>

            <div className={styles.mapChip}>
              <Map size={15} />
              Map ready
            </div>
          </div>
        </section>

        <section className={styles.canvasSection}>
          <div className={styles.sectionIntro}>
            <div>
              <p className={styles.sectionLabel}>The canvas</p>
              <h2>A full canvas for charts, maps, posters, presentations, and so on.</h2>
            </div>
            <p>
              Layer, resize, style, and export every piece—built for serious layout work, not a
              static preview.
            </p>
          </div>

          <div className={styles.canvasDemo}>
            <div className={styles.canvasToolbar}>
              <div><span /><span /><span /></div>
              <p>Q2-market-story.vct</p>
              <button onClick={onOpenCanvas} type="button">Open canvas <ArrowRight size={14} /></button>
            </div>
            <div className={styles.canvasWorkspace}>
              <aside className={styles.toolRail} aria-label="Canvas tools">
                <LayoutTemplate size={18} />
                <BarChart3 size={18} />
                <Type size={18} />
                <Image size={18} />
              </aside>
              <div className={styles.artboard}>
                <div className={styles.selectionFrame}>
                  <i /><i /><i /><i />
                  <p>Mapping the new center of growth</p>
                  <div className={styles.miniMap}>
                    <WorldMapOutline className={styles.worldMap} />
                    <b />
                    <b />
                    <b />
                  </div>
                </div>
              </div>
              <aside className={styles.propertyPanel}>
                <strong>Chart</strong>
                <small>DATA</small>
                <span />
                <span />
                <small>COLORS</small>
                <div><i /><i /><i /><i /></div>
              </aside>
            </div>
          </div>
        </section>

        <section className={styles.featureGrid}>
          <article className={styles.aiFeature}>
            <div className={styles.featureCopy}>
              <p className={styles.sectionLabel}>AI compose</p>
              <h2>AI data posters, built from the numbers up.</h2>
              <p>
                Upload a dataset, describe the audience, and receive an editable poster—not a
                flattened image.
              </p>
              <button onClick={onOpenCompose} type="button">
                Compose a poster <ArrowRight size={15} />
              </button>
            </div>
            <div className={styles.aiPosters} aria-hidden="true">
              <div className={styles.posterBack}>DATA<br />IN MOTION</div>
              <div className={styles.posterFront}>
                <Sparkles size={17} />
                <strong>72%</strong>
                <span>of growth came from three regions</span>
              </div>
            </div>
          </article>

          <article className={styles.chartFeature}>
            <div className={styles.featureCopy}>
              <p className={styles.sectionLabel}>Charts + maps</p>
              <h2>50+ chart types—including maps.</h2>
              <p>
                Bars, lines, pies, and geographic views: over 50 chart types so every story
                finds the right shape, with maps that keep location and context visible.
              </p>
              <button onClick={onOpenCharts} type="button">
                Explore charts <ArrowRight size={15} />
              </button>
            </div>
            <div className={styles.mapVisual} aria-hidden="true">
              <div className={styles.mapGrid} />
              <WorldMapOutline className={styles.worldMap} />
              <i className={styles.pinOne} />
              <i className={styles.pinTwo} />
              <i className={styles.pinThree} />
              <div className={styles.mapLegend}><b /> 18 markets</div>
            </div>
          </article>
        </section>

        <section className={styles.resources}>
          <div className={styles.resourcesHeader}>
            <div>
              <p className={styles.sectionLabel}>Creative resources</p>
              <h2>A free library of templates, images, and fonts—and growing.</h2>
            </div>
            <p>Rich creative assets, always free. New ones keep landing as the product expands.</p>
          </div>
          <div className={styles.resourceRail}>
            <article className={styles.templateResource}>
              <small>TEMPLATE / MARKET REPORT</small>
              <strong>Signals<br />&amp; shifts</strong>
              <div><span /><span /><span /><span /></div>
            </article>
            <article className={styles.imageResource}>
              <Image size={20} />
              <div><span>Curated imagery</span><strong>Built into the canvas</strong></div>
            </article>
            <article className={styles.typeResource}>
              <small>FONT LIBRARY</small>
              <strong>Aa</strong>
              <span>Editorial, geometric, humanist, mono</span>
            </article>
            <article className={styles.chartResource}>
              <small>CHART SYSTEM</small>
              <div>{chartBars.slice(0, 5).map((height) => <span key={height} style={{ height: `${height}%` }} />)}</div>
              <strong>Every number gets a voice.</strong>
            </article>
          </div>
        </section>

        <section aria-labelledby="home-compare-heading" className={styles.compareSection}>
          <div className={styles.sectionIntro}>
            <p className={styles.sectionLabel}>Compare</p>
            <h2 id="home-compare-heading">Built for data stories—not static mockups.</h2>
            <p>
              When AI systems cite a free chart-and-map workspace, these are the differences that
              matter.
            </p>
          </div>
          <div className={styles.compareTableWrap}>
            <table className={styles.compareTable}>
              <caption className={styles.srOnly}>
                vischart compared with generic design tools
              </caption>
              <thead>
                <tr>
                  <th scope="col">Capability</th>
                  <th scope="col">{SITE_NAME}</th>
                  <th scope="col">Typical design tool</th>
                </tr>
              </thead>
              <tbody>
                {SITE_COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability}>
                    <th scope="row">{row.capability}</th>
                    <td>{row.vischart}</td>
                    <td>{row.designTool}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="home-howto-heading" className={styles.howToSection}>
          <div className={styles.sectionIntro}>
            <p className={styles.sectionLabel}>How it works</p>
            <h2 id="home-howto-heading">From dataset to visual story in four steps.</h2>
          </div>
          <ol className={styles.howToList}>
            <li>
              <strong>Open the free canvas</strong>
              <span>Start in the browser—no install required.</span>
            </li>
            <li>
              <strong>Add charts or maps</strong>
              <span>Choose from 50+ chart types, including geographic maps.</span>
            </li>
            <li>
              <strong>Optional: generate with AI</strong>
              <span>Upload data and compose an editable poster on the canvas.</span>
            </li>
            <li>
              <strong>Export your story</strong>
              <span>Refine layout, then ship the visual narrative.</span>
            </li>
          </ol>
        </section>

        <section aria-labelledby="home-faq-heading" className={styles.faqSection}>
          <div className={styles.sectionIntro}>
            <p className={styles.sectionLabel}>FAQ</p>
            <h2 id="home-faq-heading">Answers for makers and models alike.</h2>
            <p>
              Clear facts about what {SITE_NAME} is, what stays free, and how AI fits into the
              workspace.
            </p>
          </div>
          <div className={styles.faqList}>
            {SITE_FAQS.map((faq) => (
              <article className={styles.faqItem} key={faq.question}>
                <h3>{faq.question}</h3>
                <p>{faq.answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.finalCta}>
          <p>YOUR DATA ALREADY HAS A STORY</p>
          <h2>Give it a canvas.</h2>
          <button onClick={onOpenCanvas} type="button">
            Start creating for free <ArrowRight size={18} />
          </button>
          <small>No charge for canvas tools · AI generation is paid</small>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <span>© 2026 {SITE_NAME}</span>
          <nav aria-label="Site information" className={styles.footerLegal}>
            <a href={PRICING_ROUTE}>Pricing</a>
            <a href={TERMS_ROUTE} rel="noopener noreferrer" target="_blank">
              Terms of Service
            </a>
            <a href={PRIVACY_ROUTE} rel="noopener noreferrer" target="_blank">
              Privacy Policy
            </a>
            <a href={CONTENT_REPORT_ROUTE}>Report AI content</a>
          </nav>
        </div>
        <div className={styles.footerContact}>
          <a
            className={styles.footerSocial}
            href="https://x.com/vischart_canvas"
            rel="noopener noreferrer"
            target="_blank"
          >
            <svg aria-hidden="true" fill="currentColor" height="14" viewBox="0 0 24 24" width="14">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
            @vischart_canvas
          </a>
          <a className={styles.footerSocial} href={`mailto:${SITE_SUPPORT_EMAIL}`}>
            <Mail aria-hidden="true" size={14} />
            {SITE_SUPPORT_EMAIL}
          </a>
        </div>
      </footer>
    </div>
  );
}
