import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './pages/Stock/stockTailwind.css';
import './styles/styles.css';
import './styles/styles-fixes.css';
import './styles/styles-responsive-enhanced.css';
import './styles/styles-navigation-fixes.css';
import './styles/styles-navbar-desktop-fix.css';
import './styles/styles-dashboard-mobile.css';
import './styles/styles-theme-system.css';
import './styles/color-theme-picker.css';
import './styles/theme-consistency.css';
// The selected color theme overrides legacy brand-colour definitions.
import './styles/color-themes.css';
// Surface/contrast rules consume the chosen palette without replacing its brand tokens.
import './styles/theme-surfaces.css';
import './styles/device-layout.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
