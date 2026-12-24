import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import PlayerApp from './PlayerApp.tsx'
import EditApp from './EditApp.tsx'
import HomeApp from './HomeApp.tsx'
import PaintApp from './PaintApp.tsx'
import './firebase' // Initialize Firebase
import { initializeStorage } from './modules/storage' // Initialize storage adapters

// Initialize storage with default adapters
initializeStorage();

const path = window.location.pathname;
const RuleDatabaseApp = lazy(() => import('./rules/RuleDatabaseApp'));
const SvgExportApp = lazy(() => import('./svg-export/SvgExportApp'));
let RootApp: React.ComponentType = HomeApp;
if (path === '/svg-export' || path.startsWith('/svg-export/')) {
  RootApp = SvgExportApp;
} else if (path === '/rules' || path === '/rules/') {
  RootApp = RuleDatabaseApp;
} else if (path.startsWith('/play')) {
  RootApp = PlayerApp;
} else if (path.startsWith('/paint')) {
  RootApp = PaintApp;
} else if (path.startsWith('/edit')) {
  RootApp = EditApp;
} else if (path.startsWith('/master')) {
  RootApp = App;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<progress aria-label="Puzzle Kit" />}>
      <RootApp />
    </Suspense>
  </StrictMode>,
)
