import React, { useEffect, useRef, useState } from 'react';

const API_BASE =
  import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com';

function getOrCreateContactId() {
  const key = 'kanari_assistant_contact_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export default function KanariChatBubble() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Bonjour ! Je suis l’assistant Kanari Service à Niamey. Comment puis-je vous aider ?',
    },
  ]);

  const contactIdRef = useRef(getOrCreateContactId());
  const bottomRef = useRef(null);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  async function handleSend(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/assistant/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'app',
          contactId: contactIdRef.current,
          text,
        }),
      });

      const data = await res.json();
      const reply =
        data?.reply ||
        "Votre message a bien été transmis à la coordination Kanari Service.";

      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch (_) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Connexion momentanément indisponible. Veuillez réessayer dans un instant.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans">
      {open && (
        <div className="mb-3 flex h-[430px] w-[340px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-emerald-700 px-4 py-3 text-white">
            <div>
              <div className="text-sm font-semibold">Kanari Assistant</div>
              <div className="text-[11px] text-emerald-100">
                Coordination • Niamey
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer le chat"
              className="rounded-lg px-2 py-1 text-sm hover:bg-emerald-800"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50 p-3">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-auto bg-emerald-700 text-white'
                    : 'bg-white text-slate-800 shadow-sm border border-slate-100'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="w-fit rounded-2xl border border-slate-100 bg-white px-3.5 py-2 text-xs text-slate-500">
                Réponse en cours…
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Écrire un message..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              Envoyer
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="ml-auto flex items-center gap-2 rounded-full bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-emerald-800"
      >
        <span>💬</span>
        <span>{open ? 'Fermer' : 'Assistant Kanari'}</span>
      </button>
    </div>
  );
}