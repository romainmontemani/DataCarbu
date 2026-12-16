// Génère le SQL des tables Better Auth (à recopier dans etl/migrations/004_auth.sql) :
//   npx tsx --env-file=.env.local scripts/sql_auth.ts
import { getMigrations } from "better-auth/db/migration";
import { betterAuth } from "better-auth";
import { Pool } from "pg";

const auth = betterAuth({
  database: new Pool({ connectionString: process.env.DATABASE_URL_AUTH, options: "-c search_path=auth" }),
  emailAndPassword: { enabled: true, disableSignUp: true },
});
const { compileMigrations } = await getMigrations(auth.options);
console.log(await compileMigrations());
process.exit(0);
