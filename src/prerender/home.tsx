import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage } from '../pages/HomePage';

const noop = () => undefined;

/** SSR markup for the marketing homepage. Author: Mike */
export function renderHomeMarkup() {
  return renderToStaticMarkup(
    <HomePage
      onOpenCanvas={noop}
      onOpenCharts={noop}
      onOpenCompose={noop}
      onOpenProjects={noop}
      onSignIn={noop}
      user={null}
    />,
  );
}
