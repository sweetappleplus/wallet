Wallet
======

Backend for a multi-currency wallet: NestJS 12, Prisma 7, GraphQL (Apollo),
PostgreSQL 19, Docker Compose with two application replicas behind nginx.

- Query a user's accounts with `balance`, `available`, statement and monthly
  statistics.
- Mutations: `deposit`, `withdraw`, `transfer`, safe under concurrency across
  replicas and idempotent on client retries.
- Why things are the way they are: [`DECISIONS.md`](DECISIONS.md).
  How to work on the code: [`CONTRIBUTING.md`](CONTRIBUTING.md).


## Running

Requirements: Docker with Compose v2. `make` is optional.

```bash
make up                 # or: docker compose up --build
make up background=yes  # detached
make down               # stop and remove containers, images and the volume
```

`make up` starts:

| service   | what                                                                                  |
|-----------|---------------------------------------------------------------------------------------|
| `db`      | PostgreSQL 19 with a named volume                                                     |
| `migrate` | one-shot job: `prisma migrate deploy` (schema + seed data); exits when done           |
| `app` x2  | two replicas of the API; each waits for `migrate` to finish and reports `/health`     |
| `nginx`   | round-robins `http://localhost:3000` across the healthy replicas                      |

Then open <http://localhost:3000/graphql> for GraphiQL, or:

```bash
make query name=Alice   # runs the README query below and prints the JSON
curl -s http://localhost:3000/health
```

Every response carries an `X-Instance` header with the hostname of the replica
that served it:

```
$ for i in 1 2 3 4; do curl -sI http://localhost:3000/health | grep -i x-instance; done
X-Instance: 915b40e5059a
X-Instance: 825b29d2e9f7
X-Instance: 915b40e5059a
X-Instance: 825b29d2e9f7
```


## API

The schema is generated from the code (code first) and served at `/graphql`.
Money is a custom `Decimal` scalar: a string with two fractional digits on
output (`"2500.10"`), a string or numeric literal on input.

```graphql
type Query {
  """A user by exact name, or null when there is no such user."""
  user(name: String!): User
}

type User {
  id: Int!
  name: String!
  accounts: [Account!]!
  """IANA time zone the months are cut in, e.g. "Europe/Berlin"."""
  monthlyStats(timeZone: String = "UTC"): [MonthlyStats!]!
}

type Account {
  id: Int!
  currency: String!
  """Settled funds: completed credits minus completed debits."""
  balance: Decimal!
  """Balance minus outgoing holds that have not been captured or released."""
  available: Decimal!
  """Every transaction touching this account, oldest first."""
  transactions: [Transaction!]!
}

type Transaction {
  id: Int!
  amount: Decimal!
  status: TransactionStatus!   # HELD | COMPLETED | FAILED
  createdAt: DateTime!
  fromAccountId: Int           # null for a deposit
  toAccountId: Int             # null for a withdrawal
  parentId: Int                # transaction this one settles (capture, release, refund)
  idempotencyKey: String
}

type MonthlyStats {
  month: String!               # YYYY-MM
  currency: String!
  income: Decimal!             # completed credits
  expense: Decimal!            # completed debits
  count: Int!                  # completed transactions
}

type Mutation {
  deposit(input: DepositInput!): Transaction!
  withdraw(input: WithdrawInput!): Transaction!
  transfer(input: TransferInput!): Transaction!
}

input DepositInput  { accountId: Int!, amount: Decimal!, idempotencyKey: String }
input WithdrawInput { accountId: Int!, amount: Decimal!, idempotencyKey: String }
input TransferInput { fromAccountId: Int!, toAccountId: Int!, amount: Decimal!, idempotencyKey: String }
```

### Semantics in one paragraph

`balance` sums `COMPLETED` rows only. `available` additionally subtracts
outgoing `HELD` rows that no later row (`parentId`) has captured or released.
`FAILED` rows and incoming holds count for nothing. `monthlyStats` groups
`COMPLETED` rows by calendar month (UTC unless `timeZone` says otherwise) and
by currency, and skips transfers between the same user's accounts. A
withdrawal or transfer succeeds only if `amount <= available`; it locks the
debited account row for the duration of the database transaction, so two
replicas cannot overdraw an account together. Details and alternatives:
[`DECISIONS.md`](DECISIONS.md).

### Mutations

```bash
curl -s http://localhost:3000/graphql -H 'content-type: application/json' -d '{
  "query": "mutation { deposit(input: { accountId: 1001, amount: \"100.00\", idempotencyKey: \"dep-2026-12-14-001\" }) { id amount status createdAt } }"
}'

curl -s http://localhost:3000/graphql -H 'content-type: application/json' -d '{
  "query": "mutation { withdraw(input: { accountId: 1001, amount: 25.5 }) { id amount fromAccountId } }"
}'

curl -s http://localhost:3000/graphql -H 'content-type: application/json' -d '{
  "query": "mutation { transfer(input: { fromAccountId: 1001, toAccountId: 501, amount: \"10\" }) { id fromAccountId toAccountId } }"
}'
```

Repeating a mutation with the same `idempotencyKey` returns the original
transaction instead of applying it again.

### Errors

Errors follow the GraphQL shape with a stable `extensions.code`:

| code                   | when                                                                    |
|------------------------|-------------------------------------------------------------------------|
| `BAD_USER_INPUT`       | amount not positive or more than two decimals, same-account transfer, bad time zone, bad idempotency key |
| `NOT_FOUND`            | an account id does not exist                                            |
| `INSUFFICIENT_FUNDS`   | `amount` exceeds `available` (`extensions.available`, `extensions.requested`) |
| `CURRENCY_MISMATCH`    | transfer between accounts in different currencies                       |
| `IDEMPOTENCY_CONFLICT` | the key was already used for a different movement                       |

```json
{
  "errors": [{
    "message": "Account 1001 has 1049.49 available, 999999.00 requested",
    "path": ["withdraw"],
    "extensions": { "code": "INSUFFICIENT_FUNDS", "accountId": 1001, "available": "1049.49", "requested": "999999.00" }
  }],
  "data": null
}
```


## Query.user results

The query from the task, run against a fresh `make up` with the seed data
(`make query name=<Name>`):

```graphql
query {
  user(name: "Alice") {
    name
    accounts {
      currency
      balance
      available
      transactions { amount createdAt }
    }
    monthlyStats {
      month
      income
      expense
      count
    }
  }
}
```

`monthlyStats` has one row per month **and currency**; the field `currency`
is available but was not requested here, which is why February 2026 appears
twice for Alice (EUR row, then USD row).

### Alice

```json
{
  "data": {
    "user": {
      "name": "Alice",
      "accounts": [
        {
          "currency": "USD",
          "balance": "5723.68",
          "available": "5423.68",
          "transactions": [
            {
              "amount": "2500.10",
              "createdAt": "2025-12-15T09:00:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-01-02T10:00:00.000Z"
            },
            {
              "amount": "0.20",
              "createdAt": "2026-01-02T10:05:00.000Z"
            },
            {
              "amount": "45.67",
              "createdAt": "2026-01-05T18:00:00.000Z"
            },
            {
              "amount": "45.67",
              "createdAt": "2026-01-06T03:00:00.000Z"
            },
            {
              "amount": "1000.00",
              "createdAt": "2026-01-10T12:00:00.000Z"
            },
            {
              "amount": "2500.10",
              "createdAt": "2026-01-15T09:00:00.000Z"
            },
            {
              "amount": "199.99",
              "createdAt": "2026-01-20T14:00:00.000Z"
            },
            {
              "amount": "50.00",
              "createdAt": "2026-01-25T11:00:00.000Z"
            },
            {
              "amount": "20.00",
              "createdAt": "2026-01-31T23:59:59.999Z"
            },
            {
              "amount": "0.30",
              "createdAt": "2026-02-01T00:00:00.000Z"
            },
            {
              "amount": "12.34",
              "createdAt": "2026-02-01T04:30:00.000Z"
            },
            {
              "amount": "49.99",
              "createdAt": "2026-02-03T11:00:00.000Z"
            },
            {
              "amount": "33.33",
              "createdAt": "2026-02-10T10:00:00.000Z"
            },
            {
              "amount": "33.33",
              "createdAt": "2026-02-11T10:00:00.000Z"
            },
            {
              "amount": "33.33",
              "createdAt": "2026-02-12T10:00:00.000Z"
            },
            {
              "amount": "150.00",
              "createdAt": "2026-02-14T10:00:00.000Z"
            },
            {
              "amount": "75.25",
              "createdAt": "2026-02-15T10:00:00.000Z"
            },
            {
              "amount": "1100.00",
              "createdAt": "2026-02-20T12:00:00.000Z"
            },
            {
              "amount": "100.00",
              "createdAt": "2026-02-28T22:00:00.000Z"
            },
            {
              "amount": "300.00",
              "createdAt": "2026-03-05T10:00:00.000Z"
            },
            {
              "amount": "80.00",
              "createdAt": "2026-03-06T10:00:00.000Z"
            },
            {
              "amount": "64.50",
              "createdAt": "2026-03-07T10:00:00.000Z"
            },
            {
              "amount": "25.00",
              "createdAt": "2026-03-08T10:00:00.000Z"
            },
            {
              "amount": "25.00",
              "createdAt": "2026-03-09T10:00:00.000Z"
            },
            {
              "amount": "1000.00",
              "createdAt": "2026-03-10T10:00:00.000Z"
            },
            {
              "amount": "2500.10",
              "createdAt": "2026-03-12T09:00:00.000Z"
            },
            {
              "amount": "500.00",
              "createdAt": "2026-03-20T12:00:00.000Z"
            },
            {
              "amount": "200.00",
              "createdAt": "2026-04-01T12:00:00.000Z"
            },
            {
              "amount": "9.97",
              "createdAt": "2026-12-01T08:00:00.000Z"
            }
          ]
        },
        {
          "currency": "USD",
          "balance": "501.23",
          "available": "301.23",
          "transactions": [
            {
              "amount": "1000.00",
              "createdAt": "2026-01-10T12:00:00.000Z"
            },
            {
              "amount": "1.23",
              "createdAt": "2026-02-01T00:00:01.000Z"
            },
            {
              "amount": "500.00",
              "createdAt": "2026-03-20T12:00:00.000Z"
            },
            {
              "amount": "200.00",
              "createdAt": "2026-04-01T12:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": "972.62",
          "available": "972.62",
          "transactions": [
            {
              "amount": "1012.00",
              "createdAt": "2026-02-20T12:00:00.000Z"
            },
            {
              "amount": "19.99",
              "createdAt": "2026-02-22T10:00:00.000Z"
            },
            {
              "amount": "19.99",
              "createdAt": "2026-02-23T10:00:00.000Z"
            },
            {
              "amount": "19.99",
              "createdAt": "2026-02-24T10:00:00.000Z"
            },
            {
              "amount": "19.99",
              "createdAt": "2026-03-03T10:00:00.000Z"
            },
            {
              "amount": "0.70",
              "createdAt": "2026-03-25T10:00:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-03-26T10:00:00.000Z"
            },
            {
              "amount": "500.00",
              "createdAt": "2026-04-02T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "GBP",
          "balance": "0.00",
          "available": "0.00",
          "transactions": []
        }
      ],
      "monthlyStats": [
        {
          "month": "2025-12",
          "income": "2500.10",
          "expense": "0.00",
          "count": 1
        },
        {
          "month": "2026-01",
          "income": "2550.40",
          "expense": "265.66",
          "count": 7
        },
        {
          "month": "2026-02",
          "income": "1012.00",
          "expense": "59.97",
          "count": 4
        },
        {
          "month": "2026-02",
          "income": "226.77",
          "expense": "1212.33",
          "count": 10
        },
        {
          "month": "2026-03",
          "income": "20.69",
          "expense": "0.10",
          "count": 3
        },
        {
          "month": "2026-03",
          "income": "2500.10",
          "expense": "64.50",
          "count": 2
        },
        {
          "month": "2026-12",
          "income": "0.00",
          "expense": "9.97",
          "count": 1
        }
      ]
    }
  }
}
```

### Bob

```json
{
  "data": {
    "user": {
      "name": "Bob",
      "accounts": [
        {
          "currency": "USD",
          "balance": "620.57",
          "available": "560.57",
          "transactions": [
            {
              "amount": "1800.00",
              "createdAt": "2026-01-15T09:00:00.000Z"
            },
            {
              "amount": "250.00",
              "createdAt": "2026-01-20T10:00:00.000Z"
            },
            {
              "amount": "125.00",
              "createdAt": "2026-02-02T10:00:00.000Z"
            },
            {
              "amount": "150.00",
              "createdAt": "2026-02-14T10:00:00.000Z"
            },
            {
              "amount": "75.25",
              "createdAt": "2026-02-15T10:00:00.000Z"
            },
            {
              "amount": "500.00",
              "createdAt": "2026-02-18T12:00:00.000Z"
            },
            {
              "amount": "88.88",
              "createdAt": "2026-03-01T07:59:59.999Z"
            },
            {
              "amount": "400.00",
              "createdAt": "2026-03-10T10:00:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-03-15T10:00:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-03-16T10:00:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-03-17T10:00:00.000Z"
            },
            {
              "amount": "60.00",
              "createdAt": "2026-03-18T10:00:00.000Z"
            },
            {
              "amount": "10.00",
              "createdAt": "2026-03-19T10:00:00.000Z"
            },
            {
              "amount": "400.00",
              "createdAt": "2026-04-05T10:00:00.000Z"
            },
            {
              "amount": "400.00",
              "createdAt": "2026-04-20T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": "309.40",
          "available": "309.40",
          "transactions": [
            {
              "amount": "460.00",
              "createdAt": "2026-02-18T12:00:00.000Z"
            },
            {
              "amount": "200.00",
              "createdAt": "2026-02-19T10:00:00.000Z"
            },
            {
              "amount": "50.00",
              "createdAt": "2026-03-01T10:00:00.000Z"
            },
            {
              "amount": "0.70",
              "createdAt": "2026-03-25T10:00:00.000Z"
            },
            {
              "amount": "0.10",
              "createdAt": "2026-03-26T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "EUR",
          "balance": "150.00",
          "available": "116.67",
          "transactions": [
            {
              "amount": "200.00",
              "createdAt": "2026-02-19T10:00:00.000Z"
            },
            {
              "amount": "50.00",
              "createdAt": "2026-03-01T10:00:00.000Z"
            },
            {
              "amount": "33.33",
              "createdAt": "2026-03-02T10:00:00.000Z"
            },
            {
              "amount": "100.00",
              "createdAt": "2026-03-04T10:00:00.000Z"
            }
          ]
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-01",
          "income": "1800.00",
          "expense": "250.00",
          "count": 2
        },
        {
          "month": "2026-02",
          "income": "460.00",
          "expense": "0.00",
          "count": 1
        },
        {
          "month": "2026-02",
          "income": "125.00",
          "expense": "575.25",
          "count": 3
        },
        {
          "month": "2026-03",
          "income": "0.10",
          "expense": "0.70",
          "count": 2
        },
        {
          "month": "2026-03",
          "income": "10.00",
          "expense": "489.18",
          "count": 6
        },
        {
          "month": "2026-04",
          "income": "400.00",
          "expense": "400.00",
          "count": 2
        }
      ]
    }
  }
}
```

### Charlie

```json
{
  "data": {
    "user": {
      "name": "Charlie",
      "accounts": [
        {
          "currency": "USD",
          "balance": "1047.23",
          "available": "1047.23",
          "transactions": [
            {
              "amount": "1000.00",
              "createdAt": "2026-01-01T01:00:00.000Z"
            },
            {
              "amount": "250.00",
              "createdAt": "2026-01-20T10:00:00.000Z"
            },
            {
              "amount": "77.77",
              "createdAt": "2026-01-22T10:00:00.000Z"
            },
            {
              "amount": "125.00",
              "createdAt": "2026-02-02T10:00:00.000Z"
            },
            {
              "amount": "120.00",
              "createdAt": "2026-02-05T10:00:00.000Z"
            },
            {
              "amount": "120.00",
              "createdAt": "2026-02-06T10:00:00.000Z"
            },
            {
              "amount": "120.00",
              "createdAt": "2026-03-02T10:00:00.000Z"
            },
            {
              "amount": "5000.00",
              "createdAt": "2026-03-03T10:00:00.000Z"
            }
          ]
        },
        {
          "currency": "GBP",
          "balance": "0.00",
          "available": "0.00",
          "transactions": [
            {
              "amount": "300.00",
              "createdAt": "2026-03-04T10:00:00.000Z"
            },
            {
              "amount": "300.00",
              "createdAt": "2026-03-05T10:00:00.000Z"
            }
          ]
        }
      ],
      "monthlyStats": [
        {
          "month": "2026-01",
          "income": "1250.00",
          "expense": "77.77",
          "count": 3
        },
        {
          "month": "2026-02",
          "income": "0.00",
          "expense": "245.00",
          "count": 2
        },
        {
          "month": "2026-03",
          "income": "120.00",
          "expense": "0.00",
          "count": 1
        }
      ]
    }
  }
}
```


## Development

```bash
npm ci                                   # Node 24; also generates the Prisma client
cp .env.example .env                     # DATABASE_URL for a local PostgreSQL
npm run migrate:deploy
npm run start:dev                        # http://localhost:3000/graphql

npm run lint && npm run typecheck
npm test                                 # unit tests (no database)
make up background=yes && make e2e       # end-to-end tests through nginx against both replicas
PRISMA_LOG=query npm run start:prod      # print every SQL statement
```

The end-to-end suite covers the query semantics against the seed data, every
mutation and error code, idempotent replays, a race of 8 identical keys, and
20 parallel withdrawals through both replicas of which exactly 5 may succeed.

### Layout

```
prisma/schema.prisma          data model
prisma/migrations/            schema, seed data, money/constraints/indexes
src/main.ts                   bootstrap, X-Instance header
src/app.module.ts             GraphQL setup, error formatting, per-request loaders
src/common/                   Decimal scalar, money helpers, domain errors
src/wallet/balance.sql.ts     balance / available / monthly stats SQL
src/wallet/ledger.service.ts  deposit, withdraw, transfer (locking, idempotency)
src/wallet/*.resolver.ts      GraphQL resolvers
src/health/                   GET /health
test/unit, test/e2e           Vitest suites
Dockerfile, docker-compose.yml, nginx.conf, Makefile
```
