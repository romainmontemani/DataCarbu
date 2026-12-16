import type { Metadata } from "next";
import Autour from "./Autour";

export const metadata: Metadata = { title: "Autour d’une adresse · Plein Carbu" };
export default function Page() { return <Autour />; }
