import { describe, expect, it } from "vitest";
import { urlPython } from "@/lib/python";

const base = "http://127.0.0.1:5000";
const q = (s: string) => new URLSearchParams(s);

describe("passerelle Python", () => {
  it("transmet les routes et paramètres autorisés", () => {
    expect(urlPython(base, ["direct"], q("carburant=Gazole&dep=75"))).toBe(`${base}/api/direct?carburant=Gazole&dep=75`);
  });
  it("refuse les autres routes", () => {
    expect(urlPython(base, ["admin"], q(""))).toBeNull();
    expect(urlPython(base, ["direct", "x"], q(""))).toBeNull();
    expect(urlPython(base, [".."], q(""))).toBeNull();
  });
  it("filtre les paramètres inconnus ou suspects", () => {
    expect(urlPython(base, ["historique"], q("periode=365&x=1&dep=../../"))).toBe(`${base}/api/historique?periode=365`);
  });
});
