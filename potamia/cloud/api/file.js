import { who, no } from "../server/who.js";
/* pictures and files stay private: a signed in person gets a link that works for one hour */
export default async function (req, res) {
  const p = String(req.query.p || ""); if (!/^(up|app)\/[\w./-]{1,120}$/.test(p) || p.includes("..")) return no(res, 400, "bad");
  const u = await who(req); if (!u) return no(res, 401, "signed_out");
  const { data, error } = await u.db.storage.from("files").createSignedUrl(p, 3600); if (error) return no(res, 404, "gone");
  res.setHeader("Cache-Control", "private, max-age=3000"); res.redirect(302, data.signedUrl);
}
