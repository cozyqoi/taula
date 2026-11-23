import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { Client } from "pg";
import { parse } from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(root, ".env");
const pendingPath = path.join(root, ".env.taula-setup.local");
const host = "127.0.0.1";
const port = 5432;
const database = "taula";
const role = "taula_app";
const connections = [];
const safeError = (message) => Object.assign(new Error(message), { safe: true });

async function open(config) {
  const client = new Client({ ...config, connectionTimeoutMillis: 5000 });
  connections.push(client);
  // Never print pg errors: an administrator may have enabled statement logging.
  client.on("error", () => {});
  await client.connect();
  return client;
}

// CREATE ROLE accepts a precomputed verifier. Plaintext never enters an SQL statement.
// PostgreSQL SCRAM-SHA-256 format; the generated password is ASCII, so no SASLprep needed.
function scramVerifier(password) {
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  const clientKey = createHmac("sha256", salted).update("Client Key").digest();
  const storedKey = createHash("sha256").update(clientKey).digest("base64");
  const serverKey = createHmac("sha256", salted).update("Server Key").digest("base64");
  return "SCRAM-SHA-256$4096:" + salt.toString("base64") + "$" + storedKey + ":" + serverKey;
}

function validateUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "postgresql:" || url.hostname !== host || url.port !== String(port) ||
      url.username !== role || url.pathname !== "/" + database || !url.password) {
    throw safeError("Existing connection settings differ from the dedicated local TAULA target. No settings changed.");
  }
  return url;
}

async function verify(connectionString) {
  const client = await open({ connectionString });
  const { rows: [state] } = await client.query(
    "SELECT current_user AS username, current_database() AS db, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls FROM pg_roles WHERE rolname = current_user"
  );
  if (state.username !== role || state.db !== database ||
      state.rolsuper || state.rolcreatedb || state.rolcreaterole || state.rolreplication || state.rolbypassrls) {
    throw safeError("The application role has unexpected privileges. No existing role was altered.");
  }
  const { rows: [owned] } = await client.query(
    "SELECT pg_get_userbyid(datdba) = current_user AS owns FROM pg_database WHERE datname = current_database()"
  );
  if (!owned.owns) throw safeError("The existing database has a different owner. No ownership was changed.");
}

try {
  const original = await fs.readFile(envPath, "utf8");
  const originalEnv = parse(original);
  if (!originalEnv.BETTER_AUTH_SECRET) throw safeError("The existing .env must contain BETTER_AUTH_SECRET; it will not be replaced.");
  if (originalEnv.DATABASE_URL) {
    validateUrl(originalEnv.DATABASE_URL);
    await verify(originalEnv.DATABASE_URL);
    console.log("TAULA database already configured. Connection and limited application privileges verified. No changes made.");
  } else {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    const admin = JSON.parse(input);
    input = "";
    if (typeof admin.user !== "string" || typeof admin.password !== "string" || !admin.password) {
      throw safeError("An administrator username and local password are required.");
    }
    const client = await open({ host, port, database: "postgres", user: admin.user, password: admin.password });
    admin.password = "";
    const existingRole = (await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role])).rowCount > 0;
    const existingDatabase = (await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [database])).rowCount > 0;
    let pending;
    try { pending = parse(await fs.readFile(pendingPath, "utf8")).DATABASE_URL; }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if ((existingRole || existingDatabase) && !pending) {
      throw safeError("taula or taula_app already exists. Setup stopped to preserve existing data and passwords. Tell Codex only that a name collision occurred.");
    }
    if (!pending) {
      const password = randomBytes(32).toString("hex");
      pending = "postgresql://" + role + ":" + password + "@" + host + ":" + port + "/" + database;
      await fs.writeFile(pendingPath, 'DATABASE_URL="' + pending + '"\n', { flag: "wx", mode: 0o600 });
    }
    const url = validateUrl(pending);
    if (!existingRole) {
      const verifier = scramVerifier(decodeURIComponent(url.password));
      // All identifiers are fixed. The verifier contains only the PostgreSQL SCRAM alphabet.
      await client.query('CREATE ROLE "taula_app" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ' + "'" + verifier + "'");
    }
    if (!existingDatabase) await client.query('CREATE DATABASE "taula" OWNER "taula_app" ENCODING \'UTF8\' TEMPLATE template0');
    await verify(pending);
    // Refuse to overwrite an .env edited while setup was running.
    if (await fs.readFile(envPath, "utf8") !== original) throw safeError(".env changed during setup. Rerun; its contents were preserved.");
    const assignment = 'DATABASE_URL="' + pending + '"';
    const matches = original.match(/^DATABASE_URL\s*=.*$/gm) ?? [];
    if (matches.length > 1) throw safeError("Multiple DATABASE_URL lines found. .env was preserved; remove the duplicate locally.");
    const updated = matches.length ? original.replace(/^DATABASE_URL\s*=.*$/m, () => assignment) :
      original.replace(/\s*$/, "") + "\n" + assignment + "\n";
    if (parse(updated).BETTER_AUTH_SECRET !== originalEnv.BETTER_AUTH_SECRET) throw safeError("Auth secret preservation check failed.");
    await fs.writeFile(envPath, updated, { mode: 0o600 });
    // Keep the ignored recovery file: no data or credentials are deleted by this setup.
    console.log("TAULA permanent database and dedicated limited user are ready.");
    console.log("DATABASE_URL saved locally. Existing authorization secret preserved.");
    console.log("No unrelated databases, existing roles or application data were modified or deleted.");
    console.log("Next: npm run db:migrate");
  }
} catch (error) {
  if (error.safe) console.error(error.message);
  else if (error.code === "28P01") console.error("PostgreSQL rejected the password. Rerun and enter it locally; do not send it to chat.");
  else if (error.code === "42501") console.error("The PostgreSQL account needs permission to create a role and a database. Existing data was preserved.");
  else if (error.code === "ECONNREFUSED") console.error("PostgreSQL is not accepting connections on 127.0.0.1:5432.");
  else console.error("Database setup could not finish. No reset or deletion was performed. Credentials and detailed errors were suppressed.");
  process.exitCode = 1;
} finally {
  await Promise.allSettled(connections.map(client => client.end()));
}
