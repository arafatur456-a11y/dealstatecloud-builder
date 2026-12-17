import { describe, expect, it } from 'vitest';
import { defaultPort } from '../src/index';

describe('@dsb/publisher', () => {
  it('knows the default ports', () => {
    expect(defaultPort('ftp')).toBe(21);
    expect(defaultPort('sftp')).toBe(22);
  });
});
