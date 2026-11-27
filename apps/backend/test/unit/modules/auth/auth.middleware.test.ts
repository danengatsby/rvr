import { afterEach, describe, expect, it, vi } from 'vitest';

const { verifyAccessToken } = vi.hoisted(() => ({
  verifyAccessToken: vi.fn(),
}));

vi.mock('@/modules/auth/auth.service', () => ({
  authService: {
    verifyAccessToken,
  },
}));

import { authenticate } from '@/modules/auth/auth.middleware';

describe('authenticate tenant membership', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects non-super-admin tokens without an organization when tenant context exists', () => {
    verifyAccessToken.mockReturnValue({
      id: 'user-without-organization',
      role: 'ADMIN',
    });

    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const next = vi.fn();

    authenticate(
      {
        headers: { authorization: 'Bearer valid-token' },
        tenant: { organizationId: 'tenant-1', plan: 'PRO', slug: 'tenant-one' },
      } as never,
      response as never,
      next
    );

    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith({
      message: 'Authenticated user does not belong to the requested tenant.',
    });
    expect(next).not.toHaveBeenCalled();
  });
});
