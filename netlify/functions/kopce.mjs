import { getStore } from "@netlify/blobs";

// PIN na úpravy sa nastavuje v Netlify ako premenná prostredia ZAPIS_PIN.
const PIN = () => process.env.ZAPIS_PIN || "";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const txt = (v, max) => String(v ?? "").trim().slice(0, max);

export default async (req) => {
  const data = getStore({ name: "kopce", consistency: "strong" });
  const fotky = getStore({ name: "fotky", consistency: "strong" });
  const kopce = (await data.get("kopce", { type: "json" })) || [];
  let ciel = (await data.get("ciel", { type: "json" })) || null;

  if (req.method === "GET") return json({ kopce, ciel });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  // Odpoveď Áno/Nie na ďalší cieľ – môže každý, kto má odkaz (bez PIN-u)
  if (body.action === "hlas") {
    const o = ciel?.ludia?.find((x) => x.id === body.osoba);
    if (!o) return json({ error: "osoba" }, 404);
    o.stav = ["ano", "nie"].includes(body.stav) ? body.stav : "";
    await data.setJSON("ciel", ciel);
    return json({ kopce, ciel });
  }
  if (!PIN()) return json({ error: "ZAPIS_PIN nie je nastavený" }, 500);
  if (String(body.pin || "") !== PIN()) return json({ error: "pin" }, 401);

  if (body.action === "check") return json({ ok: true });

  if (body.action === "save") {
    const k = body.kopec || {};
    const fields = {
      nazov: txt(k.nazov, 80) || "Bez názvu",
      vyska: Math.max(0, Math.min(9000, parseInt(k.vyska, 10) || 0)),
      kto: txt(k.kto, 600),
      datum: /^\d{4}-\d{2}-\d{2}$/.test(k.datum || "") ? k.datum : "",
      pohorie: txt(k.pohorie, 60),
    };
    const i = kopce.findIndex((x) => x.id === k.id);
    if (i >= 0) Object.assign(kopce[i], fields);
    else kopce.push({ id: newId(), fotky: [], ...fields });
  } else if (body.action === "del") {
    const i = kopce.findIndex((x) => x.id === body.id);
    if (i >= 0) {
      for (const f of kopce[i].fotky || []) await fotky.delete(f.id);
      kopce.splice(i, 1);
    }
  } else if (body.action === "ciel") {
    // Nastavenie ďalšieho cieľa (len správca). Prázdny názov = zrušiť cieľ.
    const c = body.ciel || {};
    const nazov = txt(c.nazov, 80);
    if (!nazov) {
      ciel = null;
      await data.delete("ciel");
    } else {
      const old = ciel?.ludia || [];
      const mena = String(c.ludia || "").split(/[,;\n]+/).map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 60);
      const ludia = mena.map((m) => {
        const prev = old.find((x) => x.meno.toLowerCase() === m.toLowerCase());
        return prev ? { ...prev, meno: m } : { id: newId(), meno: m, stav: "" };
      });
      ciel = {
        nazov,
        datum: /^\d{4}-\d{2}-\d{2}$/.test(c.datum || "") ? c.datum : "",
        cas: /^\d{2}:\d{2}$/.test(c.cas || "") ? c.cas : "",
        pozn: txt(c.pozn, 300),
        ludia,
      };
      await data.setJSON("ciel", ciel);
    }
    return json({ kopce, ciel });
  } else if (body.action === "delfoto") {
    const k = kopce.find((x) => x.id === body.kopec);
    if (k) {
      k.fotky = (k.fotky || []).filter((f) => f.id !== body.foto);
      await fotky.delete(body.foto);
    }
  } else {
    return json({ error: "action" }, 400);
  }

  await data.setJSON("kopce", kopce);
  return json({ kopce, ciel });
};

export const config = { path: "/api/kopce" };
