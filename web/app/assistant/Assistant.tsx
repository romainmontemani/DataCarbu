"use client";
import Discussion from "@/components/Discussion";
import EnTete from "@/components/EnTete";

export default function Assistant() {
  return (
    <>
      <EnTete sousTitre="Posez votre question : prix, stations, tendances, alertes" />
      <main>
        <section aria-labelledby="t-disc">
          <h2 id="t-disc">Assistant Plein Carbu</h2>
          <p className="note">L’assistant lit les données officielles ; il n’envoie ni n’enregistre rien sans votre validation dans « Actions à valider ». La même discussion reste ouverte dans la bulle en bas à droite des autres écrans.</p>
          <Discussion />
        </section>
      </main>
    </>
  );
}
