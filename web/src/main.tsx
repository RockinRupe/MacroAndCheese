import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.js';
// Self-hosted rather than from Google Fonts: the PWA's service worker caches it with the
// app shell, so the face is the same with or without a signal at the gym.
import '@fontsource-variable/inter';
import './styles.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The server is a few milliseconds away on the LAN, so refetching is cheap; what
      // matters is that reopening the app never shows yesterday's totals.
      staleTime: 5_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
