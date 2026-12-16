"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import ChatBot from "./ChatBot";
import EtatPipeline from "./EtatPipeline";

// Site public (ADR-012) : écrans ouverts à tous, puis écrans de l'équipe, visibles une fois connecté.
const LIENS = [
  ["/", "Vue nationale"],
  ["/autour", "Autour d’une adresse"],
  ["/simulateur", "Simulateur"],
  ["/assistant", "Assistant"],
] as const;
const LIENS_EQUIPE = [
  ["/actions", "Actions à valider"],
  ["/agents", "Agents"],
] as const;

export default function EnTete({ sousTitre }: { sousTitre: string }) {
  const ici = usePathname();
  const [equipe, setEquipe] = useState(false);
  useEffect(() => {
    fetch("/api/auth/get-session").then((r) => r.ok ? r.json() : null).then((j) => setEquipe(Boolean(j?.user))).catch(() => {});
  }, []);
  const deconnecter = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    window.location.href = "/";
  };
  return (
    <header className="entete">
      <div className="marque">
        <h1>Plein Carbu</h1>
        <p>{sousTitre}</p>
        <EtatPipeline />
      </div>
      <nav aria-label="Écrans">
        {[...LIENS, ...(equipe ? LIENS_EQUIPE : [])].map(([href, nom]) => (
          <Link key={href} href={href} aria-current={ici === href ? "page" : undefined}>{nom}</Link>
        ))}
        {equipe
          ? <button type="button" className="lien" onClick={deconnecter}>Se déconnecter</button>
          : <Link href="/connexion" aria-current={ici === "/connexion" ? "page" : undefined}>Connexion équipe</Link>}
      </nav>
      <ChatBot />
    </header>
  );
}
