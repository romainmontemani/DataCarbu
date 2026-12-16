"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ChatBot from "./ChatBot";
import EtatPipeline from "./EtatPipeline";

const LIENS = [
  ["/", "Vue nationale"],
  ["/autour", "Autour d’une adresse"],
  ["/simulateur", "Simulateur"],
  ["/assistant", "Assistant"],
  ["/actions", "Actions à valider"],
  ["/agents", "Agents"],
] as const;

export default function EnTete({ sousTitre }: { sousTitre: string }) {
  const ici = usePathname();
  const deconnecter = async () => {
    await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    window.location.href = "/connexion";
  };
  return (
    <header className="entete">
      <div className="marque">
        <h1>Plein Carbu</h1>
        <p>{sousTitre}</p>
        <EtatPipeline />
      </div>
      <nav aria-label="Écrans">
        {LIENS.map(([href, nom]) => (
          <Link key={href} href={href} aria-current={ici === href ? "page" : undefined}>{nom}</Link>
        ))}
        <button type="button" className="lien" onClick={deconnecter}>Se déconnecter</button>
      </nav>
      <ChatBot />
    </header>
  );
}
