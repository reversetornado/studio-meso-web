/**
 * Small Claude jobs outside the chat:
 *   triage(): reads an enquiry, application, service request, voicemail or
 *   email and returns { intent, summary, reply_line } for the studio alert
 *   and the visitor's auto-reply.
 *
 * Uses ANTHROPIC_API_KEY (same as the chat). Model: CLAUDE_FAST_MODEL
 * (default claude-haiku-5-5, quick and cheap). Off with AI_TRIAGE="off".
 * If Claude is unavailable, everything still works without the extra line.
 */
import Anthropic from '@anthropic-ai/sdk';

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    intent: { type: 'string', enum: ['hot', 'warm', 'cold', 'spam'] },
    summary: { type: 'string', description: 'One line for the studio team, max 200 characters' },
    reply_line: {
      type: 'string',
      description:
        'One warm, specific sentence for the auto-reply that shows we read their message. No promises, prices, dates or claims. Empty for spam.',
    },
  },
  required: ['intent', 'summary', 'reply_line'],
};

export const aiOn = (env) => !!env.ANTHROPIC_API_KEY && env.AI_TRIAGE !== 'off';

export async function triage(env, kind, text) {
  if (!aiOn(env) || !text) return null;
  try {
    const client = new Anthropic({
      apiKey: env.ANTHROPIC_API_KEY,
      ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}),
      maxRetries: 1,
      timeout: 15_000,
    });
    const res = await client.messages.create({
      model: env.CLAUDE_FAST_MODEL || 'claude-haiku-5-5',
      max_tokens: 400,
      system:
        'You sort incoming messages for Studio MESO, a spatial and communication design studio in Delhi (exhibitions, museums, retail, offices, homes, branding). Hot = a real project starting within about 3 months. Reply only through the output schema.',
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content: `Type: ${kind}\n\n${String(text).slice(0, 4000)}` }],
    });
    const t = res.content.find((b) => b.type === 'text')?.text || '';
    const out = JSON.parse(t);
    return {
      intent: out.intent,
      summary: String(out.summary || '').slice(0, 240),
      reply_line: out.intent === 'spam' ? '' : String(out.reply_line || '').slice(0, 300),
    };
  } catch (e) {
    console.error('triage failed', e?.status, e?.message);
    return null;
  }
}

/** Health: is the key set and does the API answer? (Cheap: lists one model.) */
export async function ping(env) {
  if (!env.ANTHROPIC_API_KEY) return { configured: false };
  try {
    const r = await fetch(`${env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'}/v1/models?limit=1`, {
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    });
    return { configured: true, ok: r.ok, status: r.status };
  } catch (e) {
    return { configured: true, ok: false, error: e.message };
  }
}
