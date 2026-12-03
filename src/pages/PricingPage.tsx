import { useEffect } from 'react';
import { CREDIT_COST_LABELS, CREDIT_COST_ORDER } from '../components/credits/creditLabels';
import { HOME_ROUTE, PRIVACY_ROUTE, REFUND_POLICY_ROUTE, TERMS_ROUTE } from '../lib/appRoutes';
import { CREDIT_COSTS, CREDIT_PACKS } from '../lib/creditPricing';
import { SITE_NAME } from '../lib/siteMeta';
import styles from './PricingPage.module.css';

export const PRICING_TITLE = `AI credit pricing — ${SITE_NAME}`;
export const PRICING_DESCRIPTION = 'Compare VisChart credit packs and see how many credits AI posters, images, and other AI tools use.';

const credits = new Intl.NumberFormat('en-US');
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const featureNames = {
  ...CREDIT_COST_LABELS,
  compose_pages: 'AI Compose for posters and presentations',
  image_generate: 'AI image generation',
  image_edit: 'Image editing, enhancement, expansion, or restyling',
  image_utility: 'Background removal, vectorization, or upscaling',
};

export function PricingPage() {
  useEffect(() => {
    document.title = PRICING_TITLE;
  }, []);

  const starter = CREDIT_PACKS[0];
  const posterCost = CREDIT_COSTS.compose_pages;

  return (
    <main className={styles.page} data-pricing-page>
      <div className={styles.inner}>
        <header className={styles.header}>
          <a href={HOME_ROUTE}>VisChart</a>
          <h1>AI credit pricing</h1>
          <p>The canvas is free. One-time credit packs pay for AI features such as poster generation, image editing, and chart assistance.</p>
        </header>

        <section aria-labelledby="credit-packs">
          <h2 id="credit-packs">Credit packs</h2>
          <ul className={styles.packs}>
            {CREDIT_PACKS.map((pack) => (
              <li key={pack.id}>
                <h3>{pack.name}</h3>
                <p className={styles.price}>{dollars.format(pack.priceCents / 100)}</p>
                <p>{credits.format(pack.credits)} credits</p>
              </li>
            ))}
          </ul>
          <p className={styles.note}>Prices are in USD before applicable tax. Each pack is a single purchase with no subscription or automatic renewal.</p>
        </section>

        <section aria-labelledby="feature-costs">
          <h2 id="feature-costs">Credits by AI feature</h2>
          <p className={styles.example}>
            A one-page AI poster costs <strong>{posterCost} credits</strong>. The {starter.name} pack covers
            {' '}{credits.format(Math.floor(starter.credits / posterCost))} one-page posters.
          </p>
          <table aria-labelledby="feature-costs" className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">Credits used</th>
              </tr>
            </thead>
            <tbody>
              {CREDIT_COST_ORDER.map((feature) => (
                <tr key={feature}>
                  <th scope="row">{featureNames[feature]}</th>
                  <td><strong>{CREDIT_COSTS[feature]}</strong> per {feature === 'compose_pages' ? 'generated page' : 'request'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className={styles.footer}>
          <nav aria-label="Pricing policies">
            <a href={REFUND_POLICY_ROUTE}>Refund policy</a>
            <a href={TERMS_ROUTE}>Terms of Service</a>
            <a href={PRIVACY_ROUTE}>Privacy Policy</a>
          </nav>
        </footer>
      </div>
    </main>
  );
}
