import { useEffect, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';

export function useTheme(initialMode: ThemeMode = 'system') {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('dd_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return initialMode;
  });

  useEffect(() => {
    localStorage.setItem('dd_theme', theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', isDark);
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const isCurrentlyDark = document.documentElement.classList.contains('dark');
      if (prev === 'system') return isCurrentlyDark ? 'light' : 'dark';
      return prev === 'dark' ? 'light' : 'dark';
    });
  };

  return { theme, setTheme, toggleTheme };
}
