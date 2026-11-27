import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const currentFilePath = fileURLToPath(import.meta.url);
const backendRoot = resolve(dirname(currentFilePath), '../../..');
const envModulePath = resolve(backendRoot, 'src/config/env.ts');
const baseChildEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => key !== 'JWT_SECRET' && key !== 'SENSITIVE_DATA_KEY')
);

const loadEnvModule = (envOverrides: NodeJS.ProcessEnv) =>
  execFileSync(
    process.execPath,
    ['--import', 'tsx', '--eval', `await import(${JSON.stringify(envModulePath)});`],
    {
      cwd: backendRoot,
      env: {
        ...baseChildEnv,
        ...envOverrides,
      },
      stdio: 'pipe',
    }
  );

const loadEnvModuleResult = (envOverrides: NodeJS.ProcessEnv) => {
  try {
    loadEnvModule(envOverrides);
    return { ok: true as const, output: '' };
  } catch (error) {
    const execError = error as Error & {
      stdout?: Buffer;
      stderr?: Buffer;
    };

    return {
      ok: false as const,
      output: `${execError.stdout?.toString() ?? ''}\n${execError.stderr?.toString() ?? ''}`,
    };
  }
};

describe('env config', () => {
  it('rejects missing secrets in production without reading local .env files', () => {
    const result = loadEnvModuleResult({
      NODE_ENV: 'production',
    });

    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/JWT_SECRET is required in production/);
    expect(result.output).toMatch(/SENSITIVE_DATA_KEY is required in production/);
  });

  it('rejects placeholder secrets outside test mode', () => {
    const result = loadEnvModuleResult({
      NODE_ENV: 'development',
      JWT_SECRET: 'replace-with-a-very-long-secret-value-at-least-64-characters-0001',
      SENSITIVE_DATA_KEY: 'replace-with-a-dedicated-sensitive-data-key-at-least-32-characters',
    });

    expect(result.ok).toBe(false);
    expect(result.output).toMatch(/must be an explicit secret, not a placeholder value/);
  });

  it('accepts explicit secrets outside test mode', () => {
    const result = loadEnvModuleResult({
      NODE_ENV: 'production',
      JWT_SECRET: 'production-jwt-secret-value-with-at-least-64-characters-0001xyz-extra',
      SENSITIVE_DATA_KEY: 'production-sensitive-data-key-value-at-least-32-chars',
    });

    expect(result.ok).toBe(true);
  });
});
