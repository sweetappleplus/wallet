import { hostname } from 'node:os';

/** Identifies this replica in logs, health checks and the X-Instance header. */
export const INSTANCE_ID = process.env.HOSTNAME ?? hostname();
