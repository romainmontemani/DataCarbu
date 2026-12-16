import type { Metadata } from "next";
import Simulateur from "./Simulateur";

export const metadata: Metadata = { title: "Simulateur d’économies · Plein Carbu" };
export default function Page() { return <Simulateur />; }
