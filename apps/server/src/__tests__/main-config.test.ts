import { describe, expect, it } from 'vitest';
import { readConfig } from '../main-config.js';

const base = { DATABASE_URL: 'postgres://localhost/game' };
describe('runtime configuration', () => {
  it('defaults to disabled policy and unknown SHA', () => {
    expect(readConfig(base)).toMatchObject({ allowedOrigins: [], gitSha: 'unknown', debugRoomsEnabled: false });
    expect(readConfig({ ...base, ALLOWED_ORIGINS: '' }).allowedOrigins).toEqual([]);
  });
  it('enables debug rooms in staging, permits missing DEPLOY_ENV, and refuses production by DEPLOY_ENV', () => {
    expect(readConfig({ ...base, DEPLOY_ENV: 'staging', DEBUG_ROOMS: '1' }).debugRoomsEnabled).toBe(true);
    expect(() => readConfig({ ...base, DEBUG_ROOMS: '1' })).not.toThrow();
    expect(() => readConfig({ ...base, NODE_ENV: 'production', DEBUG_ROOMS: '1' })).not.toThrow();
    expect(() => readConfig({ ...base, DEPLOY_ENV: 'production', NODE_ENV: 'test', DEBUG_ROOMS: '1' }))
      .toThrow('DEBUG_ROOMS=1 is forbidden when DEPLOY_ENV=production');
  });
  it('keeps exact origins and trims list whitespace', () => {
    expect(readConfig({ ...base, ALLOWED_ORIGINS: 'https://stage.focusima.space, http://localhost:5173', GIT_SHA: 'abc123' }))
      .toMatchObject({ allowedOrigins: ['https://stage.focusima.space', 'http://localhost:5173'], gitSha: 'abc123' });
  });
  it.each([' ', ',', 'https://a,', 'https://a/', 'https://a/path', 'ftp://a', 'https://a?q=1', 'https://a#x', 'https://u@a', 'https://a:99999', 'https://a\n.example', 'null', 'https://STAGE.focusima.space', 'https://a:443', 'http://a:80', 'https://a:08443', 'https://127.1'])('rejects invalid list %j', (value) => {
    expect(() => readConfig({ ...base, ALLOWED_ORIGINS: value })).toThrow('ALLOWED_ORIGINS');
  });
});
