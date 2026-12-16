// Crée un compte client (l'inscription libre est désactivée, ADR-009) :
//   npx tsx --env-file=.env.local scripts/creer_compte.ts prenom.nom@client.fr "Nom de la société"
// En production : même commande dans le conteneur web (Coolify → Terminal), avec les variables de production.
// Le mot de passe est généré, affiché UNE fois, à transmettre au client par un canal sûr ; jamais stocké en clair.
import { randomBytes } from "node:crypto";
import { auth } from "../lib/auth";

const [email, nom] = process.argv.slice(2);
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !nom) {
  console.error('Usage : creer_compte.ts <email> "<nom affiché>"');
  process.exit(1);
}
const ctx = await auth().$context;
if (await ctx.internalAdapter.findUserByEmail(email.toLowerCase())) {
  console.error("Ce compte existe déjà.");
  process.exit(1);
}
const motDePasse = randomBytes(18).toString("base64url");
const user = await ctx.internalAdapter.createUser({ email: email.toLowerCase(), name: nom, emailVerified: true }, { method: "admin" });
await ctx.internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: await ctx.password.hash(motDePasse) });
console.log(`Compte créé : ${email.toLowerCase()}`);
console.log(`Mot de passe (affiché une seule fois) : ${motDePasse}`);
process.exit(0);
