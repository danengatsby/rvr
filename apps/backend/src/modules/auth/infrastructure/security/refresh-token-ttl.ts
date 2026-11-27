import { env } from '@/config/env';

const defaultTtlSeconds = 7 * 24 * 60 * 60;

const parseDurationToSeconds = (value: string) => {
  const match = /^(\d+)([smhd])$/.exec(value.trim());
  if (!match) {
    return defaultTtlSeconds;
  }

  const amount = Number(match[1]);
  const unit = match[2];

  switch (unit) {
    case 's':
      return amount;
    case 'm':
      return amount * 60;
    case 'h':
      return amount * 60 * 60;
    case 'd':
      return amount * 24 * 60 * 60;
    default:
      return defaultTtlSeconds;
  }
};

export const getRefreshTokenTtlSeconds = () => parseDurationToSeconds(env.REFRESH_TOKEN_EXPIRES_IN);

export const getRefreshTokenTtlMilliseconds = () => getRefreshTokenTtlSeconds() * 1000;
