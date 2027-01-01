const { callLLM } = require('./llmClient');

const ALLOWED_STATES = new Set([
  'OPEN',
  'COLLECTING',
  'READY',
  'ESCALATED',
  'ESCALADE_HUMAIN',
  'CLOSED',
]);

function safeState(state, needsHuman = false) {
  if (needsHuman) return 'ESCALADE_HUMAIN';
  const normalized = String(state || 'OPEN').trim().toUpperCase();
  return ALLOWED_STATES.has(normalized) ? normalized : 'OPEN';
}

async function handleIncomingMessage({
  contactId,
  text,
  history = [],
  state = 'OPEN',
} = {}) {
  const safeText = String(text || '').trim();
  if (!safeText) {
    return {
      ok: true,
      contactId: contactId || null,
      intent: 'ACCUEIL',
      reply: 'Bonjour, comment Kanari Service peut-il vous aider aujourd’hui ?',
      collected: {},
      missing_fields: [],
      ready_to_create: false,
      needs_human: false,
      next_action: 'NONE',
      state: safeState(state, false),
    };
  }

  const systemPrompt = [
    'Tu es l’assistant officiel de Kanari Service à Niamey (Niger).',
    'Réponds en français clair, court et utile.',
    'Collecte : le service/produit souhaité, le quartier (ex. Gamkalé, Plateau, Lazaret), et le contact.',
    'Si tu retournes du JSON, garde les clés : intent, reply, collected, missing_fields, ready_to_create, needs_human, next_action.',
  ].join(' ');

  const safeHistory = Array.isArray(history) ? history.slice(-10) : [];

  const llmResult = await callLLM({
    systemPrompt,
    history: safeHistory,
    userMessage: safeText,
  });

  const needsHuman = Boolean(llmResult.needs_human);

  return {
    ok: true,
    contactId: contactId || null,
    intent: llmResult.intent || 'INFO_MISSION',
    reply: llmResult.reply,
    collected: llmResult.collected || {},
    missing_fields: llmResult.missing_fields || [],
    ready_to_create: Boolean(llmResult.ready_to_create),
    needs_human: needsHuman,
    next_action: llmResult.next_action || 'NONE',
    state: safeState(state, needsHuman),
  };
}

module.exports = { handleIncomingMessage, safeState };