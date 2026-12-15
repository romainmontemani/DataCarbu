"use client";
import { useEffect, useState } from "react";

/** Charge une URL JSON et la recharge toutes les `intervalleMs` (0 = une seule fois). */
export function useJson<T>(url: string | null, intervalleMs = 0) {
  const [etat, setEtat] = useState<{ donnees: T | null; erreur: string | null; chargement: boolean; recuA: Date | null }>(
    { donnees: null, erreur: null, chargement: true, recuA: null });

  useEffect(() => {
    if (!url) return;
    let actif = true;
    let ctrl = new AbortController();
    const charger = async () => {
      ctrl.abort();
      ctrl = new AbortController();
      setEtat((e) => ({ ...e, chargement: true }));
      try {
        const r = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
        const j = await r.json();
        if (!actif) return;
        if (!r.ok) setEtat((e) => ({ ...e, erreur: j.erreur ?? `Erreur ${r.status}`, chargement: false }));
        else setEtat({ donnees: j as T, erreur: null, chargement: false, recuA: new Date() });
      } catch (e) {
        if (actif && (e as Error).name !== "AbortError")
          setEtat((s) => ({ ...s, erreur: "Réseau indisponible", chargement: false }));
      }
    };
    charger();
    const t = intervalleMs > 0 ? setInterval(charger, intervalleMs) : undefined;
    return () => { actif = false; ctrl.abort(); if (t) clearInterval(t); };
  }, [url, intervalleMs]);

  return etat;
}
