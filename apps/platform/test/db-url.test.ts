import { describe, expect, it } from 'vitest';
import { connectionOptions } from '../lib/db';

const verified = { minVersion: 'TLSv1.2', rejectUnauthorized: true };

describe('DATABASE_URL TLS options', () => {
  it('leaves a plain address alone', () => {
    expect(connectionOptions('mysql://dsb:dsb@127.0.0.1:3306/dsb_dev')).toEqual({
      uri: 'mysql://dsb:dsb@127.0.0.1:3306/dsb_dev',
    });
  });

  it('reads the JSON form mysql2 documents (TiDB Cloud, PlanetScale)', () => {
    const url = 'mysql://u:p@gateway01.example.com:4000/app?ssl={"rejectUnauthorized":true}';
    expect(connectionOptions(url)).toEqual({ uri: 'mysql://u:p@gateway01.example.com:4000/app', ssl: verified });
    const encoded = `mysql://u:p@h:4000/app?ssl=${encodeURIComponent('{"minVersion":"TLSv1.3","rejectUnauthorized":true}')}`;
    expect(connectionOptions(encoded).ssl).toEqual({ minVersion: 'TLSv1.3', rejectUnauthorized: true });
  });

  it('turns the short forms into verified TLS', () => {
    for (const query of [
      'ssl=true',
      'ssl=1',
      'tls=true',
      'sslaccept=strict',
      'sslmode=REQUIRED',
      'sslmode=verify-full',
    ]) {
      expect(connectionOptions(`mysql://u:p@h:4000/app?${query}`), query).toEqual({
        uri: 'mysql://u:p@h:4000/app',
        ssl: verified,
      });
    }
  });

  it('keeps other parameters for mysql2', () => {
    expect(connectionOptions('mysql://u:p@h/app?ssl=true&connectTimeout=5000')).toEqual({
      uri: 'mysql://u:p@h/app?connectTimeout=5000',
      ssl: verified,
    });
  });
});
