import { renderToStaticMarkup } from 'react-dom/server';
import { LegalPage } from '../pages/LegalPage';
import type { LegalDocId } from '../lib/legalDocs';

/** SSR markup for Terms of Service and Privacy Policy. Author: Mike */
export function renderLegalMarkup(id: LegalDocId) {
  return renderToStaticMarkup(<LegalPage id={id} />);
}
