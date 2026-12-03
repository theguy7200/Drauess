import { useEffect, useState } from 'react';

export function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('drauess_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('drauess_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('drauess_theme', 'light');
    }
  }, [dark]);

  return { dark, toggleDark: () => setDark((d) => !d) };
}
