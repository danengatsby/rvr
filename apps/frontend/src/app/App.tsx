import { useEffect } from 'react';
import { AuthBootstrap } from '@/app/providers/AuthBootstrap';
import { NotificationFeedProvider } from '@/app/providers/NotificationFeedProvider';
import { RouterProvider } from 'react-router-dom';
import { QueryProvider } from '@/app/providers/QueryProvider';
import { router } from '@/app/router';
import { useThemeStore } from '@/store/themeStore';

export const App = () => {
  const theme = useThemeStore((state) => state.theme);

  // Apply theme on mount and when theme changes
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  return (
    <QueryProvider>
      <AuthBootstrap>
        <NotificationFeedProvider>
          <RouterProvider router={router} />
        </NotificationFeedProvider>
      </AuthBootstrap>
    </QueryProvider>
  );
};
