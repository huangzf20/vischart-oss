import { renderToStaticMarkup } from 'react-dom/server';
import { PricingPage } from '../pages/PricingPage';

export { PRICING_DESCRIPTION, PRICING_TITLE } from '../pages/PricingPage';

export function renderPricingMarkup() {
  return renderToStaticMarkup(<PricingPage />);
}
