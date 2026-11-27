import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasRequiredPlan, requirePlan } from '@/middleware/plan-guard.middleware';

const buildResponse = () => {
  const response = {
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response;

  vi.mocked(response.status).mockReturnValue(response);

  return response;
};

describe('plan guard middleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('checks whether the current organization plan is allowed', () => {
    expect(hasRequiredPlan('PRO', ['PRO', 'ENTERPRISE'])).toBe(true);
    expect(hasRequiredPlan('ENTERPRISE', ['PRO', 'ENTERPRISE'])).toBe(true);
    expect(hasRequiredPlan('BASIC', ['PRO', 'ENTERPRISE'])).toBe(false);
  });

  it('allows the request when the tenant plan matches one of the accepted plans', () => {
    const middleware = requirePlan('PRO', 'ENTERPRISE');
    const request = {
      tenant: {
        organizationId: 'org-1',
        plan: 'PRO',
        slug: 'acme',
      },
    } as Request;
    const response = buildResponse();
    const next = vi.fn();

    middleware(request, response, next);

    expect(next).toHaveBeenCalledOnce();
    expect(response.status).not.toHaveBeenCalled();
  });

  it('rejects the request when the tenant plan does not have access', () => {
    const middleware = requirePlan('PRO', 'ENTERPRISE');
    const request = {
      tenant: {
        organizationId: 'org-1',
        plan: 'BASIC',
        slug: 'starter',
      },
    } as Request;
    const response = buildResponse();
    const next = vi.fn();

    middleware(request, response, next);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith({
      error: 'Feature not available on current plan',
      requiredPlan: 'PRO',
      currentPlan: 'BASIC',
    });
  });

  it('rejects the request when the tenant context is missing', () => {
    const middleware = requirePlan('ENTERPRISE');
    const request = {} as Request;
    const response = buildResponse();
    const next = vi.fn();

    middleware(request, response, next);

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith({
      error: 'Feature not available on current plan',
      requiredPlan: 'ENTERPRISE',
      currentPlan: null,
    });
  });
});
