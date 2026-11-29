import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { apiService } from '@/services/api';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore } from '@/store/themeStore';
import { getErrorMessage } from '@/utils/errors';

export const Navbar = () => {
  const queryClient = useQueryClient();
  const { user, logout, isLoggingOut } = useAuth();
  const { theme, toggleTheme } = useThemeStore();
  const status = useAuthStore((state) => state.status);
  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiService.getNotifications(8),
    enabled: status === 'authenticated',
  });
  const markAllReadMutation = useMutation({
    mutationFn: () => apiService.markAllNotificationsRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((notification) => !notification.isRead).length;
  const notificationsTitle =
    notifications.length > 0
      ? notifications
          .slice(0, 3)
          .map((notification) => notification.title)
          .join('\n')
      : 'Nu există notificări recente.';
  const notificationsError = notificationsQuery.isError
    ? getErrorMessage(notificationsQuery.error, 'Nu am putut încărca notificările.')
    : null;

  return (
    <header className="app-header">
      <div className="topbar">
        <div className="topbar-context">
          <strong className="topbar-context-user">{user?.fullName ?? user?.email ?? 'Operator'}</strong>
        </div>
        <div className="topbar-actions">
          <span className="badge" title={notificationsTitle}>
            {notificationsQuery.isPending ? '...' : unreadCount}
          </span>
          {unreadCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => void markAllReadMutation.mutateAsync()}
              disabled={markAllReadMutation.isPending}
              title="Marchează toate notificările ca citite"
            >
              {markAllReadMutation.isPending ? 'Se salvează...' : 'Citite'}
            </Button>
          ) : null}
          <div className="topbar-user">
            {notificationsError ? <div className="field-error">{notificationsError}</div> : null}
          </div>
          <Button type="button" variant="ghost" onClick={() => void logout()} disabled={isLoggingOut}>
            {isLoggingOut ? 'Se iese...' : 'Ieși din cont'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={toggleTheme}
            title={`Schimbă la mod ${theme === 'light' ? 'întunecat' : 'luminos'}`}
            style={{ fontSize: '1.2rem' }}
          >
            {theme === 'light' ? '🌙' : '☀️'}
          </Button>
        </div>
      </div>
    </header>
  );
};
