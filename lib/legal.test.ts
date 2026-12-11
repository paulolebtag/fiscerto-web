import { describe, it, expect } from "vitest";
import {
  VERSAO_TERMOS,
  VERSAO_PRIVACIDADE,
  URL_TERMOS,
  URL_PRIVACIDADE,
  DOCUMENTOS,
  precisaReaceitar,
  type AceiteRegistrado,
} from "./legal";

/** Espelha tests/gherkin/L3.1-consentimento.feature */

describe("versões vigentes", () => {
  it("existe versão e URL para cada documento", () => {
    expect(VERSAO_TERMOS).toBeTruthy();
    expect(VERSAO_PRIVACIDADE).toBeTruthy();
    expect(URL_TERMOS).toMatch(/^\/|^https?:\/\//);
    expect(URL_PRIVACIDADE).toMatch(/^\/|^https?:\/\//);
  });

  it("versão em formato N.N (o flow e o HTML legal comparam por string)", () => {
    expect(VERSAO_TERMOS).toMatch(/^\d+\.\d+$/);
    expect(VERSAO_PRIVACIDADE).toMatch(/^\d+\.\d+$/);
  });

  it("DOCUMENTOS lista os dois, com a versão vigente de cada", () => {
    expect(DOCUMENTOS.map((d) => d.documento).sort()).toEqual(["privacidade", "termos"]);
    expect(DOCUMENTOS.find((d) => d.documento === "termos")?.versao).toBe(VERSAO_TERMOS);
  });
});

describe("precisaReaceitar", () => {
  const vigentes: AceiteRegistrado[] = [
    { documento: "termos", versao: VERSAO_TERMOS },
    { documento: "privacidade", versao: VERSAO_PRIVACIDADE },
  ];

  it("quem aceitou as versões vigentes não é incomodado", () => {
    expect(precisaReaceitar(vigentes)).toBe(false);
  });

  it("versão antiga de um documento exige novo aceite", () => {
    const antigo: AceiteRegistrado[] = [
      { documento: "termos", versao: "0.9" },
      { documento: "privacidade", versao: VERSAO_PRIVACIDADE },
    ];
    expect(precisaReaceitar(antigo)).toBe(true);
  });

  it("conta sem nenhum aceite precisa aceitar", () => {
    expect(precisaReaceitar([])).toBe(true);
  });

  it("aceite de um documento só não basta", () => {
    expect(precisaReaceitar([{ documento: "termos", versao: VERSAO_TERMOS }])).toBe(true);
  });

  it("tolera entrada nula/indefinida sem estourar", () => {
    expect(precisaReaceitar(null as unknown as AceiteRegistrado[])).toBe(true);
    expect(precisaReaceitar(undefined as unknown as AceiteRegistrado[])).toBe(true);
  });

  it("ignora documento desconhecido vindo do banco", () => {
    const comLixo = [...vigentes, { documento: "outro" as "termos", versao: "9.9" }];
    expect(precisaReaceitar(comLixo)).toBe(false);
  });
});
