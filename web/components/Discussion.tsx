"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EXEMPLES } from "@/lib/discussion";
import { useDiscussion } from "./useDiscussion";

/** Fil de discussion avec l'assistant (page « Assistant » et bulle flottante). */
export default function Discussion({ compacte = false, champRef }: { compacte?: boolean; champRef?: React.RefObject<HTMLTextAreaElement | null> }) {
  const { messages, envoi, envoyer, nouvelleDiscussion } = useDiscussion();
  const [texte, setTexte] = useState("");
  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => { fin.current?.scrollIntoView({ block: "end" }); }, [messages.length, envoi]);

  const poser = (q: string) => { setTexte(""); void envoyer(q); };

  return (
    <div className={compacte ? "discussion-compacte" : undefined}>
      <div className="discussion" aria-live="polite">
        {messages.length === 0 && (
          <div className="bloc">
            <p style={{ marginTop: 0 }}>Bonjour ! Je réponds sur les prix, les stations et les tendances. Par exemple :</p>
            <div className="actions-boutons">
              {EXEMPLES.map((e) => <button key={e} type="button" className="secondaire exemple" onClick={() => poser(e)}>{e}</button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`message ${m.auteur}${m.erreur ? " erreur" : ""}`}>
            <span className="note" style={{ margin: 0 }}>{m.auteur === "moi" ? "Vous" : "Assistant"}</span>
            <div>{m.texte}</div>
            {m.action && <p className="note"><Link href="/actions">Valider ou refuser cette action →</Link></p>}
            {m.note && <p className="note">{m.note}</p>}
          </div>
        ))}
        {envoi && <p className="note"><span className="points" aria-hidden>●●●</span> L’assistant consulte les données… (10 à 40 s)</p>}
        <div ref={fin} />
      </div>
      <form className="formulaire" onSubmit={(e) => { e.preventDefault(); poser(texte); }}>
        <label className="large">Votre question
          <textarea ref={champRef} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={1000} rows={compacte ? 2 : 3}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); poser(texte); } }} />
        </label>
        <button className="principal" disabled={envoi || texte.trim().length < 2}>Envoyer</button>
        {messages.length > 0 && <button type="button" className="lien" onClick={nouvelleDiscussion}>Nouvelle discussion</button>}
      </form>
    </div>
  );
}
