"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import EnTete from "@/components/EnTete";

type Message = { auteur: "moi" | "assistant"; texte: string; note?: string; action?: boolean };
type Reponse = { texte?: string; fil?: string; statut?: string; action_id?: number | null; verification?: { ok: boolean }; outils?: string[]; mesures?: { duree_ms: number }; erreur?: string };

const EXEMPLES = [
  "Où faire le plein de gazole le moins cher près de la place Bellecour à Lyon ?",
  "Le prix du gazole va-t-il baisser cette semaine en Gironde ?",
  "Préviens-moi si le gazole passe sous 1,60 € dans le Rhône.",
];

export default function Assistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const fil = useRef<string | undefined>(undefined);

  const envoyer = async (question: string) => {
    if (question.trim().length < 2 || envoi) return;
    setMessages((m) => [...m, { auteur: "moi", texte: question }]);
    setTexte(""); setEnvoi(true);
    const r = await fetch("/api/v1/assistant", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: question, fil: fil.current }),
    }).catch(() => null);
    const j: Reponse = r ? await r.json().catch(() => ({})) : { erreur: "Réseau indisponible." };
    setEnvoi(false);
    if (!r?.ok || j.erreur) {
      setMessages((m) => [...m, { auteur: "assistant", texte: j.erreur ?? `Erreur ${r?.status}`, note: "Réessayez dans un instant." }]);
      return;
    }
    fil.current = j.fil ?? fil.current;
    const notes: string[] = [];
    if (j.verification && !j.verification.ok) notes.push("Attention : un chiffre de cette réponse n’a pas été retrouvé dans les données ; vérifiez-le.");
    if (j.mesures) notes.push(`Réponse en ${(j.mesures.duree_ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`);
    setMessages((m) => [...m, { auteur: "assistant", texte: j.texte || "…", note: notes.join(" · "), action: j.statut === "en_attente_validation" }]);
  };

  return (
    <>
      <EnTete sousTitre="Posez votre question : prix, stations, tendances, alertes" />
      <main>
        <section aria-labelledby="t-disc">
          <h2 id="t-disc">Assistant Plein Carbu</h2>
          <p className="note">L’assistant lit les données officielles ; il n’envoie ni n’enregistre rien sans votre validation dans « Actions à valider ».</p>
          <div className="discussion" aria-live="polite">
            {messages.length === 0 && (
              <div className="bloc">
                <p>Exemples :</p>
                <div className="actions-boutons">
                  {EXEMPLES.map((e) => <button key={e} type="button" className="secondaire" onClick={() => envoyer(e)}>{e}</button>)}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`message ${m.auteur}`}>
                <span className="note" style={{ margin: 0 }}>{m.auteur === "moi" ? "Vous" : "Assistant"}</span>
                <div>{m.texte}</div>
                {m.action && <p className="note"><Link href="/actions">Valider ou refuser cette action →</Link></p>}
                {m.note && <p className="note">{m.note}</p>}
              </div>
            ))}
            {envoi && <p className="note">L’assistant consulte les données… (5 à 30 s)</p>}
          </div>
          <form className="formulaire" onSubmit={(e) => { e.preventDefault(); envoyer(texte); }}>
            <label className="large">Votre question
              <textarea value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={1000}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); envoyer(texte); } }} />
            </label>
            <button className="principal" disabled={envoi}>Envoyer</button>
            {messages.length > 0 && <button type="button" className="secondaire" onClick={() => { setMessages([]); fil.current = undefined; }}>Nouvelle discussion</button>}
          </form>
        </section>
      </main>
    </>
  );
}
