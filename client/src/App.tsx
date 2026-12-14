import { BrowserRouter, useLocation } from 'react-router-dom';
import { AppRoutes } from './router';
import { ThemeProvider } from './pages/admin/shared/ThemeContext';
import FontProvider from './components/feature/FontProvider';
import { Suspense, useEffect } from 'react';
import PageLoader from './components/feature/PageLoader';
import { cancelAllApiRequests } from './services/api';
import { dropInflightSiteData } from './services/siteDataCache';

function AppContent() {
  const location = useLocation();

  useEffect(() => {
    return () => {
      // React runs this cleanup before the next page's effects. Aborting here
      // cancels the page being left, and does not cancel the page being opened.
      dropInflightSiteData();
      cancelAllApiRequests();
    };
  }, [location.pathname]);

  return (
    <Suspense fallback={<PageLoader />}>
      <AppRoutes />
    </Suspense>
  );
}

function App() {
  return (
    <ThemeProvider>
      <FontProvider>
        <BrowserRouter basename={__BASE_PATH__}>
          <AppContent />
        </BrowserRouter>
      </FontProvider>
    </ThemeProvider>
  );
}

export default App;
