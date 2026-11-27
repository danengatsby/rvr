import type { Socket } from 'socket.io-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('socket.io-client', () => ({
  io: vi.fn(),
}));

const getAuthStateMock = vi.fn(() => ({
  accessToken: 'stored-access-token',
}));

vi.mock('@/store/authStore', () => ({
  useAuthStore: {
    getState: getAuthStateMock,
  },
}));

import { io } from 'socket.io-client';

const ioMock = vi.mocked(io);

describe('socket service', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
    ioMock.mockReset();
    getAuthStateMock.mockReset();
    getAuthStateMock.mockReturnValue({
      accessToken: 'stored-access-token',
    });
  });

  it('creates a singleton client for the main namespace', async () => {
    const socket = { id: 'main-socket' } as unknown as Socket;
    ioMock.mockReturnValue(socket);

    const { getSocket } = await import('@/services/socket');

    expect(getSocket()).toBe(socket);
    expect(getSocket()).toBe(socket);
    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(ioMock).toHaveBeenCalledWith(undefined, {
      autoConnect: false,
      transports: ['websocket'],
      withCredentials: true,
      auth: {
        token: 'stored-access-token',
      },
    });
  });

  it('creates a chat socket using the configured base URL', async () => {
    vi.stubEnv('VITE_SOCKET_URL', 'https://socket.taxi.local');
    const chatSocket = { id: 'chat-socket' } as unknown as Socket;
    ioMock.mockReturnValue(chatSocket);

    const { createChatSocket } = await import('@/services/socket');

    expect(createChatSocket('ride-1', 'token-123')).toBe(chatSocket);
    expect(ioMock).toHaveBeenCalledWith('https://socket.taxi.local/chat', {
      autoConnect: false,
      transports: ['websocket'],
      withCredentials: true,
      auth: {
        rideId: 'ride-1',
        token: 'token-123',
      },
    });
  });

  it('falls back to the relative chat namespace when no base URL is set', async () => {
    const chatSocket = { id: 'chat-socket' } as unknown as Socket;
    ioMock.mockReturnValue(chatSocket);

    const { createChatSocket } = await import('@/services/socket');

    expect(createChatSocket('ride-2', 'token-456')).toBe(chatSocket);
    expect(ioMock).toHaveBeenCalledWith('/chat', {
      autoConnect: false,
      transports: ['websocket'],
      withCredentials: true,
      auth: {
        rideId: 'ride-2',
        token: 'token-456',
      },
    });
  });

  it('updates the singleton socket auth payload when a new token is provided', async () => {
    const socket = {
      id: 'main-socket',
      auth: {},
    } as unknown as Socket;
    ioMock.mockReturnValue(socket);

    const { getSocket } = await import('@/services/socket');

    getSocket();
    expect((socket as { auth: Record<string, string> }).auth).toEqual({
      token: 'stored-access-token',
    });

    getSocket('fresh-token');
    expect((socket as { auth: Record<string, string> }).auth).toEqual({
      token: 'fresh-token',
    });
  });
});
