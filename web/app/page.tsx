import Tableau from "@/components/Tableau";
import { departements } from "@/lib/donnees";

export const dynamic = "force-dynamic";

export default async function Accueil() {
  const deps = await departements().catch(() => []);
  return <Tableau departements={deps} />;
}
