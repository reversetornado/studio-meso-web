import Anthropic from "@anthropic-ai/sdk";
import { who, ours, no, boss } from "../server/who.js";
import { pick } from "../server/json.js";
export default async function (req, res) {
  if (req.method !== "POST" || !ours(req)) return no(res, 405, "no");
  const u = await who(req); if (!u) return no(res, 401, "signed_out");
  const { text, images = [], web } = req.body || {};
  if (typeof text !== "string" || !text || text.length > 200000 || !Array.isArray(images) || images.length > 5) return no(res, 400, "bad");
  if (images.some(i => !/^image\/(jpeg|png|webp|gif)$/.test(i?.type) || !/^[A-Za-z0-9+/=]+$/.test(i?.data || ""))) return no(res, 400, "bad");
  const { data: may } = await boss().rpc("os_ai", { u: u.uid, most: +process.env.AI_PER_DAY || 60 }); if (!may) return no(res, 429, "rate_limited");
  const messages = [{ role: "user", content: [...images.map(i => ({ type: "image", source: { type: "base64", media_type: i.type, data: i.data } })), { type: "text", text: text + "\n\nAnswer with the JSON only." }] }];
  try {
    const client = new Anthropic(); let m;
    for (let n = 0; n < 5; n++) {
      m = await client.beta.messages.stream({
        model: "claude-opus-5-6", max_tokens: 32000, output_config: { effort: "medium" }, thinking: { type: "adaptive" },
        betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
        ...(web ? { tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 6 }] } : {}), messages
      }).finalMessage();
      if (m.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: m.content });      // a long search goes on from where it stopped
    }
    if (m.stop_reason !== "end_turn") return no(res, 502, m.stop_reason);
    const j = pick(m.content.filter(b => b.type === "text").map(b => b.text).join("")); if (j === undefined) return no(res, 502, "not_json");
    res.json({ json: j });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return no(res, 429, "rate_limited");
    if (e instanceof Anthropic.APIError) { console.error("ask", e.status, e.message); return no(res, 502, "server_error") }
    console.error("ask", e?.message); no(res, 502, "server_error");
  }
}
