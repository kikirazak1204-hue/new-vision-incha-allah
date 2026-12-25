import React, { useState, useRef, useEffect } from 'react';

const API_URL =
  import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com';

export default function DrawerMessagePartenaire({
  ouvert,
  open,
  onFermer,
  onClose,
  produit,
  token,
  userId,
}) {
  const isOpen = Boolean(ouvert ?? open);
  const handleClose = onFermer ?? onClose;

  const [messages, setMessages] = useState([]);
  const [texte, setTexte] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [erreur, setErreur] = useState('');

  // États pour l'enregistrement vocal
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const endRef = useRef(null);

  const produitId = produit?.id ?? produit?._id;
  const partenaireId =
    produit?.vendeurId ??
    produit?.prestataireId ??
    produit?.boutiqueId ??
    produit?.ownerId;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  // Chargement de l'historique à l'ouverture
  useEffect(() => {
    if (!isOpen || !produitId) return;

    let cancelled = false;
    const chargerMessages = async () => {
      setLoading(true);
      setErreur('');
      try {
        const res = await fetch(
          `${API_URL}/api/messages/produit/${produitId}`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }
        );
        if (!res.ok) {
          if (!cancelled) setMessages([]);
          return;
        }
        const data = await res.json();
        const liste = Array.isArray(data)
          ? data
          : Array.isArray(data?.messages)
          ? data.messages
          : [];
        if (!cancelled) setMessages(liste);
      } catch {
        if (!cancelled) setMessages([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    chargerMessages();
    return () => {
      cancelled = true;
    };
  }, [isOpen, produitId, token]);

  // Nettoyage du micro si on ferme le tiroir
  useEffect(() => {
    if (!isOpen && recording) {
      arreterEnregistrement(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const envoyerMessageTexte = async (e) => {
    e.preventDefault();
    const contenu = texte.trim();
    if (!contenu || sending) return;

    setSending(true);
    setErreur('');

    const nouveauMsg = {
      id: `local_${Date.now()}`,
      type: 'text',
      contenu,
      senderId: userId || 'me',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, nouveauMsg]);
    setTexte('');

    try {
      await fetch(`${API_URL}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          produitId,
          partenaireId,
          type: 'text',
          contenu,
        }),
      });
    } catch {
      setErreur("Message affiché localement (connexion au serveur en attente).");
    } finally {
      setSending(false);
    }
  };

  const demarrerEnregistrement = async () => {
    setErreur('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErreur("L'enregistrement vocal n'est pas supporté sur ce navigateur.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (audioChunksRef.current.length === 0) return;

        const audioBlob = new Blob(audioChunksRef.current, {
          type: mediaRecorder.mimeType || 'audio/webm',
        });
        const audioUrl = URL.createObjectURL(audioBlob);

        const msgVocal = {
          id: `vocal_${Date.now()}`,
          type: 'audio',
          audioUrl,
          duree: recordSeconds,
          senderId: userId || 'me',
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, msgVocal]);

        // Envoi vers le backend (FormData)
        try {
          const formData = new FormData();
          formData.append('audio', audioBlob, `vocal-${Date.now()}.webm`);
          if (produitId) formData.append('produitId', produitId);
          if (partenaireId) formData.append('partenaireId', partenaireId);
          formData.append('type', 'audio');

          await fetch(`${API_URL}/api/messages/audio`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData,
          });
        } catch {
          // Le vocal reste lisible immédiatement dans la discussion
        }
      };

      mediaRecorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErreur("Accès au microphone refusé. Autorise le micro dans ton navigateur.");
    }
  };

  const arreterEnregistrement = (annuler = false) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (annuler) {
      audioChunksRef.current = [];
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    setRecordSeconds(0);
  };

  const formatDuree = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-black/40"
      onClick={handleClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-[#10213b]">
              Message partenaire
            </h2>
            {produit?.nom && (
              <p className="text-xs text-slate-500">{produit.nom}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg px-2 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Fermer
          </button>
        </div>

        {/* Fil de discussion */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
          {loading && (
            <p className="text-center text-xs text-slate-500">
              Chargement des messages...
            </p>
          )}

          {!loading && messages.length === 0 && (
            <p className="rounded-xl bg-white p-3 text-center text-sm text-slate-500 shadow-sm">
              Aucun message pour le moment. Écris un message ou envoie un vocal au partenaire.
            </p>
          )}

          {messages.map((msg, idx) => {
            const isMe = !userId || String(msg.senderId) === String(userId) || msg.senderId === 'me';
            return (
              <div
                key={msg.id || idx}
                className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                    isMe
                      ? 'bg-[#10213b] text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {msg.type === 'audio' || msg.audioUrl ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] opacity-80">
                        Message vocal {msg.duree ? `(${formatDuree(msg.duree)})` : ''}
                      </span>
                      <audio
                        controls
                        src={msg.audioUrl || msg.url}
                        className="h-8 w-56 max-w-full"
                      />
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words">
                      {msg.contenu || msg.texte || msg.message}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {erreur && (
          <div className="border-t bg-amber-50 px-4 py-1.5 text-xs text-amber-800">
            {erreur}
          </div>
        )}

        {/* Barre d'envoi (texte + vocal) */}
        <div className="border-t bg-white p-3">
          {recording ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                <span className="text-sm font-medium text-red-700">
                  Enregistrement... {formatDuree(recordSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => arreterEnregistrement(true)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => arreterEnregistrement(false)}
                  className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Envoyer le vocal
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={envoyerMessageTexte} className="flex items-center gap-2">
              <button
                type="button"
                onClick={demarrerEnregistrement}
                title="Enregistrer un message vocal"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100"
              >
                🎤
              </button>
              <input
                type="text"
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder="Écrire un message..."
                className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-sm outline-none focus:border-[#10213b]"
              />
              <button
                type="submit"
                disabled={sending || !texte.trim()}
                className="rounded-full bg-[#10213b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Envoyer
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
