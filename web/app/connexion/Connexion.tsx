"use client";
import { useState } from "react";

// Comptes créés par l'équipe uniquement (pas d'inscription) : scripts/creer_compte.ts
export default function Connexion() {
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnvoi(true); setErreur(null);
    const r = await fetch("/api/auth/sign-in/email", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), password: f.get("motdepasse") }),
    }).catch(() => null);
    setEnvoi(false);
    if (r?.ok) {
      const suite = new URLSearchParams(window.location.search).get("suite") ?? "/";
      window.location.href = suite.startsWith("/") && !suite.startsWith("//") ? suite : "/";
    } else setErreur(r?.status === 429 ? "Trop d’essais : patientez une minute." : "E-mail ou mot de passe incorrect.");
  };

  return (
    <main className="connexion">
      <div className="marque"><h1>Plein Carbu</h1><p>Espace réservé aux clients</p></div>
      <form className="bloc formulaire" onSubmit={envoyer}>
        <label>Adresse e-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label>Mot de passe<input name="motdepasse" type="password" autoComplete="current-password" required minLength={12} /></label>
        {erreur && <p className="alerte" role="alert">{erreur}</p>}
        <button className="principal" disabled={envoi}>{envoi ? "Connexion…" : "Se connecter"}</button>
        <p className="note">Pas encore de compte ? Votre accès est créé par l’équipe Plein Carbu.</p>
      </form>
    </main>
  );
}
