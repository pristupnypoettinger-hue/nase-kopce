import { getStore } from "@netlify/blobs";

const PIN = () => process.env.ZAPIS_PIN || "";
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export default async (req, context) => {
  const fotky = getStore({ name: "fotky", consistency: "strong" });

  // Zobrazenie fotky: GET /api/foto/<id>
  if (req.method === "GET") {
    const id = context.params?.id;
    if (!id) return json({ error: "id" }, 400);
    const r = await fotky.getWithMetadata(id, { type: "arrayBuffer" });
    if (!r) return new Response("Nenájdené", { status: 404 });
    return new Response(r.data, {
      headers: {
        "Content-Type": r.metadata?.type || "image/jpeg",
        "Cache-Control": id === "pozadie" ? "public, max-age=60" : "public, max-age=31536000, immutable",
      },
    });
  }

  // Nahratie fotky: POST /api/foto?kopec=<id>, telo = obrázok, hlavička x-pin
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!PIN()) return json({ error: "ZAPIS_PIN nie je nastavený" }, 500);
  if ((req.headers.get("x-pin") || "") !== PIN()) return json({ error: "pin" }, 401);

  const kopecId = new URL(req.url).searchParams.get("kopec");
  const type = req.headers.get("content-type") || "image/jpeg";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: "typ" }, 400);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 5_500_000) return json({ error: "velkost" }, 413);

  // Pozadie stránky: POST /api/foto?pozadie=1
  if (new URL(req.url).searchParams.get("pozadie")) {
    await fotky.set("pozadie", buf, { metadata: { type } });
    return json({ ok: true });
  }

  const data = getStore({ name: "kopce", consistency: "strong" });
  const kopce = (await data.get("kopce", { type: "json" })) || [];
  const k = kopce.find((x) => x.id === kopecId);
  if (!k) return json({ error: "kopec" }, 404);

  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await fotky.set(id, buf, { metadata: { type } });
  k.fotky = k.fotky || [];
  k.fotky.push({ id, w: Number(req.headers.get("x-w")) || 0, h: Number(req.headers.get("x-h")) || 0 });
  await data.setJSON("kopce", kopce);
  return json({ kopce });
};

export const config = { path: ["/api/foto", "/api/foto/:id"] };
