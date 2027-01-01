const axios = require('axios');

function parseLLMOutput(rawText) {
  if (!rawText) {
    return {
      intent: 'ACCUEIL',
      reply: 'Bonjour, comment Kanari Service peut-il vous aider aujourd’hui ?',
      collected: {},
      missing_fields: [],
      ready_to_create: false,
      needs_human: false,
      next_action: 'NONE',
    };
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      intent: parsed.intent || 'INFO_MISSION',
      reply: parsed.reply || rawText,
      collected:
        parsed.collected && typeof parsed.collected === 'object'
          ? parsed.collected
          : {},
      missing_fields: Array.isArray(parsed.missing_fields)
        ? parsed.missing_fields
        : [],
      ready_to_create: Boolean(parsed.ready_to_create),
      needs_human: Boolean(parsed.needs_human),
      next_action: parsed.next_action || 'NONE',
    };
  } catch (_) {
    return {
      intent: 'INFO_MISSION',
      reply: rawText,
      collected: {},
      missing_fields: [],
      ready_to_create: false,
      needs_human: false,
      next_action: 'NONE',
    };
  }
}

async function callGemini({ systemPrompt, history = [], userMessage }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY manquante');
  }

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    })),
    {
      role: 'user',
      parts: [{ text: String(userMessage || '') }],
    },
  ];

  const response = await axios.post(
    url,
    {
      systemInstruction: systemPrompt
        ? { parts: [{ text: systemPrompt }] }
        : undefined,
      contents,
    },
    { timeout: 25000 }
  );

  const rawText =
    response.data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim() || '';

  return parseLLMOutput(rawText);
}

async function callOpenRouter({ systemPrompt, history = [], userMessage }) {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY manquante');
  }

  const model = (
    process.env.OPENROUTER_MODEL || 'google/gemma-3-27b-it:free'
  ).trim();
  const res = await axios.post(
    '[https://openrouter.ai/api/v1/chat/completions](https://openrouter.ai/api/v1/chat/completions)',
    {
      model,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...history.map((m) => ({
          role: m.role,
          content: String(m.content || ''),
        })),
        { role: 'user', content: String(userMessage || '') },
      ],
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 25000,
    }
  );

  return parseLLMOutput(res.data?.choices?.[0]?.message?.content || '');
}

async function callLLM(payload) {
  const provider = (process.env.LLM_PROVIDER || 'gemini').toLowerCase().trim();

  try {
    if (provider === 'openrouter') {
      return await callOpenRouter(payload);
    }
    return await callGemini(payload);
  } catch (err) {
    console.error(
      '[llmClient] Erreur fournisseur:',
      err.response?.status || err.message
    );

    if (provider !== 'openrouter' && process.env.OPENROUTER_API_KEY) {
      try {
        return await callOpenRouter(payload);
      } catch (fallbackErr) {
        console.error(
          '[llmClient] Fallback OpenRouter échoué:',
          fallbackErr.message
        );
      }
    }

    return {
      intent: 'ESCALADE_HUMAIN',
      reply:
        "Le service d'assistance automatique est momentanément indisponible. Votre demande a été notée pour validation par la coordination Kanari Service.",
      collected: {},
      missing_fields: [],
      ready_to_create: false,
      needs_human: true,
      next_action: 'HUMAN_SUPPORT',
    };
  }
}

module.exports = { callLLM };