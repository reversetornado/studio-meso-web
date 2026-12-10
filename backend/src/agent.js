/**
 * One assistant turn: send the conversation to Claude, run any tool calls
 * (save_lead, request_human), and return the text for the visitor.
 *
 * Messages API with a manual loop (not Managed Agents): the assistant only
 * needs two of our own tools, answers in a second or two, keeps all data in
 * our D1 database, and lets a person take over from WhatsApp at any time.
 */
import Anthropic from '@anthropic-ai/sdk';
import { systemPrompt } from './prompt.js';

export const TOOLS = [
  {
    name: 'save_lead',
    description:
      'Save or update the visitor as a sales lead for Studio MESO and alert the studio on WhatsApp. Call as soon as you have a name and a phone number or email, and again when you learn important new details.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        name: { type: 'string', description: 'Visitor name' },
        phone: { type: 'string', description: 'Phone or WhatsApp number as given, or empty' },
        email: { type: 'string', description: 'Email as given, or empty' },
        project_type: {
          type: 'string',
          enum: ['exhibition', 'museum', 'retail', 'office', 'residential', 'branding', 'other'],
        },
        city: { type: 'string', description: 'City of the project, or empty' },
        timeline: { type: 'string', description: 'When they want to start, in their words, or empty' },
        budget: { type: 'string', description: 'Budget range if they shared one, or empty' },
        summary: { type: 'string', description: 'Two or three sentence brief for the studio' },
        intent: { type: 'string', enum: ['hot', 'warm', 'cold'], description: 'hot = ready to start within 3 months' },
      },
      required: ['name', 'phone', 'email', 'project_type', 'city', 'timeline', 'budget', 'summary', 'intent'],
    },
  },
  {
    name: 'request_human',
    description:
      'Ask a person at Studio MESO to join this chat. Use when the visitor asks for a person, is unhappy, or asks something the facts do not answer.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: { reason: { type: 'string', description: 'One line for the studio' } },
      required: ['reason'],
    },
  },
];

const MAX_ROUNDS = 4;

/**
 * @param env     Worker env (ANTHROPIC_API_KEY, CLAUDE_MODEL, ANTHROPIC_BASE_URL for tests)
 * @param history Claude message list for this conversation (stored append-only)
 * @param runTool async (name, input) => string, executes our tools
 * @returns { text, appended } where appended are the new messages to store
 */
export async function runTurn(env, history, runTool) {
  const client = new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}),
    maxRetries: 2,
    timeout: 45_000,
  });
  const model = env.CLAUDE_MODEL || 'claude-opus-5-5';
  const messages = [...history];
  const appended = [];
  const parts = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: systemPrompt(), cache_control: { type: 'ephemeral' } }],
      tools: TOOLS,
      messages,
    });

    // keep the full assistant content (thinking blocks included) exactly as returned
    const assistant = { role: 'assistant', content: res.content };
    messages.push(assistant);
    appended.push(assistant);
    for (const b of res.content) if (b.type === 'text' && b.text.trim()) parts.push(b.text.trim());

    if (res.stop_reason === 'refusal') {
      if (!parts.length)
        parts.push('Sorry, I cannot help with that here. You can reach the studio directly on WhatsApp or by phone.');
      break;
    }
    if (res.stop_reason !== 'tool_use') break;

    const results = [];
    for (const b of res.content) {
      if (b.type !== 'tool_use') continue;
      let out;
      try {
        out = await runTool(b.name, b.input);
      } catch (e) {
        out = `Error: ${e.message}`;
      }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: out });
    }
    const user = { role: 'user', content: results };
    messages.push(user);
    appended.push(user);
  }
  return { text: parts.join('\n\n'), appended };
}
