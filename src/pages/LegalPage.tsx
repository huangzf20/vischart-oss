import { useEffect } from 'react';
import { HOME_ROUTE, PRIVACY_ROUTE, TERMS_ROUTE } from '../lib/appRoutes';
import {
  getLegalDocument,
  legalDocumentTitle,
  type LegalDocId,
} from '../lib/legalDocs';
import { LEGAL_EFFECTIVE_DATE, LEGAL_VERSION, SITE_LEGAL_NAME_EN, SITE_NAME, SITE_SUPPORT_EMAIL } from '../lib/siteMeta';
import styles from './LegalPage.module.css';

type LegalPageProps = {
  id: LegalDocId;
};

/** Public Terms of Service / Privacy Policy document. Author: Mike */
export function LegalPage({ id }: LegalPageProps) {
  const legalDoc = getLegalDocument(id);

  useEffect(() => {
    globalThis.document.title = legalDocumentTitle(id);
  }, [id]);

  return (
    <main className={styles.page} data-legal-page={id}>
      <article className={styles.inner}>
        <p className={styles.brand}>{SITE_NAME}</p>
        <h1>{legalDoc.title}</h1>
        <p className={styles.effective}>Version {LEGAL_VERSION[id]} · Updated and effective {LEGAL_EFFECTIVE_DATE}</p>
        {legalDoc.sections.map((section) => (
          <section className={styles.section} id={section.id} key={section.heading}>
            <h2>{section.heading}</h2>
            {section.blocks.map((block, index) =>
              block.type === 'ul' ? (
                <ul key={`${section.heading}-ul-${index}`}>
                  {block.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p key={`${section.heading}-p-${index}`}>
                  {block.text}
                  {block.link && <> <a href={block.link.href}>{block.link.label}</a>.</>}
                </p>
              ),
            )}
          </section>
        ))}
        <footer className={styles.footer}>
          <nav aria-label="Legal" className={styles.links}>
            <a href={TERMS_ROUTE}>Terms of Service</a>
            <a href={PRIVACY_ROUTE}>Privacy Policy</a>
            <a href={HOME_ROUTE}>{SITE_NAME}</a>
          </nav>
          <p>
            © 2026 {SITE_NAME}
            {' · '}
            {SITE_LEGAL_NAME_EN}
            {' · '}
            <a href={`mailto:${SITE_SUPPORT_EMAIL}`}>{SITE_SUPPORT_EMAIL}</a>
          </p>
        </footer>
      </article>
    </main>
  );
}
