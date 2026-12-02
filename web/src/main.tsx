import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { useTranslation } from './i18n';
import App from './App';
import './styles/global.css';
import './styles/landing.css';

/** Remounts the tree when the language changes, so every plain
 *  fmtNum()/fmtDate() call (which isn't a hook) re-evaluates in the new
 *  locale. The query cache lives above this, so no data is refetched. */
function LocaleBoundary({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  return <div key={i18n.language} style={{ display: 'contents' }}>{children}</div>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LocaleBoundary>
        <App />
      </LocaleBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
