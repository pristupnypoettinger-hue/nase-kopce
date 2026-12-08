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

  if (req.method === "GET") return json({ kopce });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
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
  return json({ kopce });
};

export const config = { path: "/api/kopce" };
