/* the first whole piece of JSON in an answer, also when a sentence stands before it or after it */
export function pick(t) {
  try { return JSON.parse(t) } catch {}
  for (let i = 0; i < t.length; i++) if (t[i] === "{" || t[i] === "[") {
    let d = 0, q = 0;
    for (let j = i; j < t.length; j++) { const c = t[j]; if (q) { if (c === "\\") j++; else if (c === '"') q = 0 } else if (c === '"') q = 1; else if (c === "{" || c === "[") d++; else if ((c === "}" || c === "]") && !--d) { try { return JSON.parse(t.slice(i, j + 1)) } catch { break } } }
  }
  return undefined;
}
