import { useTheme } from '../context/ThemeContext';

export { ThemeProvider, useTheme } from '../context/ThemeContext';

export function ThemeToggle({
  className = '',
  showLabel = true,
}) {
  const { theme, toggleTheme, isDark } = useTheme();
  const isKm = typeof document !== 'undefined' && document.documentElement.lang === 'km';
  const label = isDark ? (isKm ? 'ងងឹត' : 'Dark') : (isKm ? 'ភ្លឺ' : 'Light');
  const title = isDark
    ? isKm ? 'ប្តូរទៅទម្រង់ភ្លឺ' : 'Switch to Light Mode'
    : isKm ? 'ប្តូរទៅទម្រង់ងងឹត' : 'Switch to Dark Mode';

  return (
    <button
      type="button"
      className={`theme-toggle-btn ${isDark ? 'is-dark' : 'is-light'} ${className}`}
      onClick={toggleTheme}
      title={title}
      aria-label="Toggle dark or light mode"
    >
      <span className="theme-toggle-icon" aria-hidden="true">{isDark ? '🌙' : '☀️'}</span>
      {showLabel && (
        <span className="theme-toggle-text">{label}</span>
      )}
    </button>
  );
}

