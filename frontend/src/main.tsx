import React from 'react';
import ReactDOM from 'react-dom/client';
import { MapProvider } from 'react-map-gl/maplibre';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';

import { CssBaseline } from '@mui/material';

import '@fontsource/roboto/latin-300.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import { init } from '@plausible-analytics/tracker';
import dayjs from 'dayjs';
import 'dayjs/locale/nl-be';
import relativeTime from 'dayjs/plugin/relativeTime';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { SnackbarProvider } from 'notistack';

import Navigation from './Navigation';
import OfflineSync from './components/OfflineSync.tsx';
import RegisterServiceWorker from './components/RegisterServiceWorker.tsx';
import { notifications } from './config';
import { store } from './store';
import AppThemeProvider from './theme/AppThemeProvider.tsx';

if (import.meta.env.VITE_DOMAIN) {
  init({
    domain: import.meta.env.VITE_DOMAIN,
    endpoint: 'https://pls.tijsb.be/api/event',
  });
}

dayjs.extend(utc);
dayjs.extend(relativeTime);
dayjs.extend(timezone);
dayjs.locale('nl-be');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <AppThemeProvider>
        <CssBaseline enableColorScheme />
        <SnackbarProvider {...notifications}>
          <MapProvider>
            <BrowserRouter>
              <Navigation />
            </BrowserRouter>
          </MapProvider>
          <RegisterServiceWorker />
          <OfflineSync />
        </SnackbarProvider>
      </AppThemeProvider>
    </Provider>
  </React.StrictMode>,
);
