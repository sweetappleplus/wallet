function env(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value === '' ? undefined : value;
}

function required(name: string): string {
  const value = env(name);
  if (value === undefined) {
    throw new Error(`Environment variable ${name} is required`);
  }
  return value;
}

function port(name: string, fallback: number): number {
  const raw = env(name);
  if (raw === undefined) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(
      `Environment variable ${name} must be a port, got "${raw}"`,
    );
  }
  return value;
}

function flag(name: string, fallback: boolean): boolean {
  const raw = env(name);
  return raw === undefined ? fallback : raw === 'true' || raw === '1';
}

/** Process configuration, read once at import time and validated. */
export const config = {
  // Read lazily so modules can be imported (e.g. by unit tests) without a database.
  get databaseUrl(): string {
    return required('DATABASE_URL');
  },
  port: port('PORT', 3000),
  graphqlPlayground: flag('GRAPHQL_PLAYGROUND', true),
  production: process.env.NODE_ENV === 'production',
};
