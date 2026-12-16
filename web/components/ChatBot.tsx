"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Discussion from "./Discussion";
import { useDiscussion } from "./useDiscussion";

/** Bulle de discussion présente sur tous les écrans connectés : l'assistant sans quitter la page. */
export default function ChatBot() {
  const ici = usePathname();
  const [ouvert, setOuvert] = useState(false);
  const { envoi, messages } = useDiscussion();
  const champ = useRef<HTMLTextAreaElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (ouvert) champ.current?.focus(); }, [ouvert]);
  useEffect(() => {
    if (!ouvert) return;
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(false); bouton.current?.focus(); } };
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [ouvert]);

  if (ici === "/assistant") return null;   // la page Assistant affiche déjà la discussion en grand

  const nonLue = !ouvert && messages.length > 0 && messages[messages.length - 1].auteur === "assistant";
  return (
    <>
      {ouvert && (
        <div className="chatbot" role="dialog" aria-label="Assistant Plein Carbu" aria-modal="false">
          <div className="chatbot-tete">
            <strong>Assistant Plein Carbu</strong>
            <span>
              <Link href="/assistant" className="note">Plein écran</Link>
              <button type="button" className="fermer" aria-label="Fermer l’assistant" onClick={() => { setOuvert(false); bouton.current?.focus(); }}>×</button>
            </span>
          </div>
          <p className="note chatbot-info">Données officielles uniquement ; rien n’est envoyé sans votre validation.</p>
          <Discussion compacte champRef={champ} />
        </div>
      )}
      <button ref={bouton} type="button" className="chatbot-bouton" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        {ouvert ? <span aria-hidden>×</span> : (
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
            <path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" strokeLinecap="round" />
          </svg>)}{ouvert ? "Fermer" : envoi ? "Réponse en cours…" : "Assistant"}
        {nonLue && <span className="pastille-nouveau">nouveau</span>}
      </button>
    </>
  );
}
