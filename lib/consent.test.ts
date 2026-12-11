import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

/**
 * Testa lib/consent.ts (G8.3) sem DOM real: stub de window + localStorage.
 * Import dinâmico por teste (vi.resetModules) pra o Set de listeners nascer limpo.
 */

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    _map: m,
  };
}

let gtag: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.resetModules();
  const ls = fakeStorage();
  gtag = vi.fn();
  vi.stubGlobal("localStorage", ls);
  vi.stubGlobal("window", { localStorage: ls, gtag });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("consent — estado inicial", () => {
  it("sem escolha salva, getConsent é null (banner deve aparecer)", async () => {
    const { getConsent } = await import("./consent");
    expect(getConsent()).toBeNull();
  });

  it("valor inválido no storage é tratado como null", async () => {
    localStorage.setItem("hf_cookie_consent", "banana");
    const { getConsent } = await import("./consent");
    expect(getConsent()).toBeNull();
  });
});

describe("consent — aceitar/recusar", () => {
  it("aceitar persiste 'granted' e dá consent update granted no gtag", async () => {
    const { setConsent, getConsent } = await import("./consent");
    setConsent("granted");
    expect(getConsent()).toBe("granted");
    expect(gtag).toHaveBeenCalledWith("consent", "update", {
      analytics_storage: "granted",
    });
  });

  it("recusar persiste 'denied' e mantém analytics_storage denied", async () => {
    const { setConsent, getConsent } = await import("./consent");
    setConsent("denied");
    expect(getConsent()).toBe("denied");
    expect(gtag).toHaveBeenCalledWith("consent", "update", {
      analytics_storage: "denied",
    });
  });
});

describe("consent — assinatura", () => {
  it("notifica os inscritos ao mudar e o unsubscribe corta", async () => {
    const { setConsent, subscribeConsent } = await import("./consent");
    const spy = vi.fn();
    const off = subscribeConsent(spy);
    setConsent("granted");
    expect(spy).toHaveBeenCalledTimes(1);
    off();
    setConsent("denied");
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
