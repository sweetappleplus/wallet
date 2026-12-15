/** Minimal GraphQL client for the e2e suite. */

export const GRAPHQL_URL = process.env.GRAPHQL_URL ?? 'http://localhost:3000/graphql';

export interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string; extensions?: { code?: string } }[];
  /** Replica that served the request, from the X-Instance header. */
  instance: string | null;
}

export async function gql<T = unknown>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<GraphQLResponse<T>> {
  const response = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json()) as Omit<GraphQLResponse<T>, 'instance'>;
  return { ...body, instance: response.headers.get('x-instance') };
}

export function errorCode<T>(response: GraphQLResponse<T>): string | undefined {
  return response.errors?.[0]?.extensions?.code;
}

export interface AccountSnapshot {
  id: number;
  currency: string;
  balance: string;
  available: string;
}

export async function account(id: number, userName: string): Promise<AccountSnapshot> {
  const response = await gql<{
    user: { accounts: AccountSnapshot[] } | null;
  }>(
    `query ($name: String!) { user(name: $name) { accounts { id currency balance available } } }`,
    { name: userName },
  );
  const found = response.data?.user?.accounts.find((a) => a.id === id);
  if (!found) {
    throw new Error(`Account ${id} of ${userName} not found: ${JSON.stringify(response)}`);
  }
  return found;
}

export interface TransactionPayload {
  id: number;
  amount: string;
  status: string;
  fromAccountId: number | null;
  toAccountId: number | null;
  idempotencyKey: string | null;
}

const TRANSACTION_FIELDS = 'id amount status fromAccountId toAccountId idempotencyKey';

export function deposit(input: { accountId: number; amount: string; idempotencyKey?: string }) {
  return gql<{ deposit: TransactionPayload }>(
    `mutation ($input: DepositInput!) { deposit(input: $input) { ${TRANSACTION_FIELDS} } }`,
    { input },
  );
}

export function withdraw(input: { accountId: number; amount: string; idempotencyKey?: string }) {
  return gql<{ withdraw: TransactionPayload }>(
    `mutation ($input: WithdrawInput!) { withdraw(input: $input) { ${TRANSACTION_FIELDS} } }`,
    { input },
  );
}

export function transfer(input: {
  fromAccountId: number;
  toAccountId: number;
  amount: string;
  idempotencyKey?: string;
}) {
  return gql<{ transfer: TransactionPayload }>(
    `mutation ($input: TransferInput!) { transfer(input: $input) { ${TRANSACTION_FIELDS} } }`,
    { input },
  );
}

/** Unique per test run so suites can be re-run against the same database. */
export function uniqueKey(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function plus(a: string, b: string): string {
  return (Math.round(Number(a) * 100) + Math.round(Number(b) * 100)) / 100 + '';
}

export function money(value: number | string): string {
  return Number(value).toFixed(2);
}
