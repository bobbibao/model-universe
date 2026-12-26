import { describe, expect, it } from 'vitest';
import { fromContainer } from '../src/sample-shop.ts';
import { DOCKER_DATABASE_URL, redisNumberOf } from '../src/settings.ts';

describe('addresses inside a container', () => {
  it('gives this machine another name under Docker Desktop, and only this machine', () => {
    expect(fromContainer('postgres://me:localhost@localhost:5432/shop', false)).toBe(
      'postgres://me:localhost@host.docker.internal:5432/shop',
    );
    expect(fromContainer('postgres://me@127.0.0.1/shop', false)).toBe('postgres://me@host.docker.internal/shop');
    expect(fromContainer('postgres://me@db.example:5432/shop', false)).toBe('postgres://me@db.example:5432/shop');
  });

  it('keeps them on Linux, where the container shares the network of the machine', () => {
    expect(fromContainer(DOCKER_DATABASE_URL, true)).toBe(DOCKER_DATABASE_URL);
  });
});

it('keeps the jobs of another database apart from those of the sample shop', () => {
  expect(redisNumberOf(DOCKER_DATABASE_URL)).toBe(0);
  const other = redisNumberOf('postgres://me@localhost:5432/shop');
  expect(other).toBeGreaterThan(0);
  expect(other).toBeLessThan(16);
});
