import { create } from 'zustand';

export type Theme = 'light' | 'dark';

interface ThemeStore {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

// Get initial theme from localStorage or system preference
const getInitialTheme = (): Theme => {
  // Check localStorage first
  const stored = localStorage.getItem('app-theme');
  if (stored === 'light' || stored === 'dark') {
    return stored as Theme;
  }

  // Check system preference
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }

  return 'light';
};

const applyTheme = (theme: Theme): void => {
  const html = document.documentElement;
  html.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('app-theme', theme);
};

export const useThemeStore = create<ThemeStore>((set) => {
  const initialTheme = getInitialTheme();
  applyTheme(initialTheme);

  return {
    theme: initialTheme,
    toggleTheme: () =>
      set((state) => {
        const newTheme = state.theme === 'light' ? 'dark' : 'light';
        applyTheme(newTheme);
        return { theme: newTheme };
      }),
    setTheme: (theme) => {
      applyTheme(theme);
      set({ theme });
    },
  };
});
