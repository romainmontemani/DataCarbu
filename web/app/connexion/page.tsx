import type { Metadata } from "next";
import Connexion from "./Connexion";

export const metadata: Metadata = { title: "Connexion · Plein Carbu" };

export default function Page() {
  return <Connexion />;
}
