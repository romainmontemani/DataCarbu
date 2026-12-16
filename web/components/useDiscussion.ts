"use client";
import { useSyncExternalStore } from "react";
import { borner, messageAssistant, type Message, type ReponseAssistant } from "@/lib/discussion";

// Une seule conversation par onglet, partagée entre la bulle de discussion et la page « Assistant ».
// Conservée en sessionStorage : elle survit aux changements de page, pas à la fermeture de l'onglet.
type Etat = { messages: Message[]; fil?: string; envoi: boolean };
const CLE = "plein-carbu.discussion";
const VIDE: Etat = { messages: [], envoi: false };
let etat: Etat = VIDE;
let charge = false;
const abonnes = new Set<() => void>();

function lire(): Etat {
  if (!charge && typeof window !== "undefined") {
    charge = true;
    try { const s = JSON.parse(sessionStorage.getItem(CLE) ?? "null"); if (s) etat = { messages: s.messages ?? [], fil: s.fil, envoi: false }; } catch { /* stockage indisponible */ }
  }
  return etat;
}
function ecrire(e: Etat) {
  etat = e;
  try { sessionStorage.setItem(CLE, JSON.stringify({ messages: e.messages, fil: e.fil })); } catch { /* stockage plein ou interdit */ }
  abonnes.forEach((f) => f());
}

export async function envoyer(question: string) {
  const q = question.trim();
  const e = lire();
  if (q.length < 2 || e.envoi) return;
  ecrire({ ...e, messages: borner([...e.messages, { auteur: "moi", texte: q }]), envoi: true });
  const r = await fetch("/api/v1/assistant", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: q, fil: e.fil }),
  }).catch(() => null);
  const j: ReponseAssistant = r ? await r.json().catch(() => ({})) : {};
  const m = messageAssistant(!!r?.ok, r?.status ?? null, j);
  ecrire({ messages: borner([...etat.messages, m]), fil: j.fil ?? etat.fil, envoi: false });
}

export const nouvelleDiscussion = () => ecrire({ ...VIDE });

export function useDiscussion() {
  const e = useSyncExternalStore((f) => { abonnes.add(f); return () => abonnes.delete(f); }, lire, () => VIDE);
  return { ...e, envoyer, nouvelleDiscussion };
}
