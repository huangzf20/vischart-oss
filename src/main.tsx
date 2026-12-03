import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { shouldDiscardPrerenderedHome } from './lib/appRoutes';
import './styles/index.css';

const root = document.getElementById('root');
if (root && shouldDiscardPrerenderedHome(window.location.pathname)) {
  root.replaceChildren();
}

createRoot(root!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
