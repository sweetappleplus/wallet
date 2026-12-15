// Runs the README `Query.user` query for one user and prints the JSON result.
//
//   node scripts/user-query.mjs Alice
//   GRAPHQL_URL=http://localhost:3000/graphql node scripts/user-query.mjs Bob

const url = process.env.GRAPHQL_URL ?? 'http://localhost:3000/graphql';
const name = process.argv[2] ?? 'Alice';

const query = `
query ($name: String!) {
  user(name: $name) {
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
}`;

const response = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ query, variables: { name } }),
});

const body = await response.json();
console.log(JSON.stringify(body, null, 2));
if (!response.ok || body.errors) {
  process.exitCode = 1;
}
