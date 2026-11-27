import { RouterProvider } from 'react-router-dom';
import { AuthBootstrap } from '@/app/providers/AuthBootstrap';
import { QueryProvider } from '@/app/providers/QueryProvider';
import { router } from '@/app/router';

export const App = () => (
  <QueryProvider>
    <AuthBootstrap>
      <RouterProvider router={router} />
    </AuthBootstrap>
  </QueryProvider>
);
