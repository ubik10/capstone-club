import {readFile, writeFile} from "node:fs/promises";

const token = process.env.CLOUDFLARE_API_TOKEN;
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !/^[0-9a-f]{32}$/i.test(account ?? "")) {
  throw new Error("Set CLOUDFLARE_API_TOKEN and a valid CLOUDFLARE_ACCOUNT_ID in GitHub Actions.");
}
const config = JSON.parse(await readFile("wrangler.example.jsonc", "utf8"));
const database = config.d1_databases[0];
const endpoint = new URL(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database`);

async function cloudflare(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    const code = data?.errors?.[0]?.code;
    throw new Error(`Cloudflare D1 request failed (HTTP ${response.status}${code ? `, code ${code}` : ""}). Check the account ID and token permissions.`);
  }
  return data.result;
}

const listUrl = new URL(endpoint);
listUrl.searchParams.set("name", database.database_name);
const databases = await cloudflare(listUrl);
const existing = databases.find(entry => entry.name === database.database_name);
const result = existing ?? await cloudflare(endpoint, {
  method: "POST",
  body: JSON.stringify({name: database.database_name}),
});
if (!/^[0-9a-f-]{36}$/i.test(result?.uuid ?? "")) throw new Error("Cloudflare did not return a valid D1 database ID.");
database.database_id = result.uuid;
config.account_id = account;
await writeFile("wrangler.jsonc", JSON.stringify(config, null, 2) + "\n");
console.log(`${existing ? "Reusing" : "Created"} D1 database ${database.database_name}.`);
