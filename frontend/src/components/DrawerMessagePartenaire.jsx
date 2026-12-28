import React, { useState, useRef, useEffect, useCallback } from 'react';

const API_URL = (
  import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com'
).replace(/\/$/, '');

const resolveMediaUrl = (url) => {
  if (!url) return '';
  if (/^(https?:|blob:|data:)/i.test(url)) return url;
  return `${API_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};

const formatHeure = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};

const formatDuree = (sec) => {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
};

const getInitiales = (nom = '?') =>
  String(nom)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';

export default function DrawerMessagePartenaire({
  ouvert,
  open,
  onFermer,
  onClose,
  produit,
  reservationId = null,
  token,
  user,
  userId,
  clientId: clientIdProp,
  interlocuteur,
}) {
  const isOpen = Boolean(ouvert ?? open);
  const handleClose = onFermer ?? onClose;

  const effectiveToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);

  const currentUserId = userId ?? user?.id ?? user?._id ?? user?.userId ?? null;
  const currentUserName = user?.nom ?? user?.name ?? user?.prenom ?? 'Vous';

  const produitId = produit?.id ?? produit?._id ?? produit?.produitId ?? null;
  const fournisseurUserId = produit?.fournisseur?.userId ?? produit?.fournisseurUserId ?? null;

  const clientIdExterne = clientIdProp ?? interlocuteur?.id ?? interlocuteur?.clientId ?? null;

  const isPartnerUser = Boolean(
    user?.role === 'partenaire' ||
      user?.role === 'prestataire' ||
      user?.role === 'vendeur' ||
      user?.role === 'fournisseur' ||
      user?.role === 'admin' ||
      user?.roleAdmin ||
      user?.habilitationAdmin ||
      (currentUserId != null &&
        fournisseurUserId != null &&
        String(currentUserId) === String(fournisseurUserId)) ||
      (clientIdExterne != null &&
        currentUserId != null &&
        String(clientIdExterne) !== String(currentUserId))
  );

  const clientIdCible = isPartnerUser
    ? Number(clientIdExterne) || null
    : Number(currentUserId) || null;

  const nomInterlocuteur =
    interlocuteur?.nom ??
    produit?.fournisseur?.nom ??
    produit?.partenaireNom ??
    produit?.vendeurNom ??
    (isPartnerUser ? 'Client' : 'Partenaire Kanari');

  const [messages, setMessages] = useState([]);
  const [texte, setTexte] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [erreur, setErreur] = useState('');

  // Enregistrement vocal
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recordSecondsRef = useRef(0);
  const cancelRecordRef = useRef(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const endRef = useRef(null);
  const prevCountRef = useRef(0);

  // Réinitialise l'affichage quand on change de conversation ou de produit
  useEffect(() => {
    setMessages([]);
    setErreur('');
    prevCountRef.current = 0;
  }, [reservationId, produitId, clientIdCible]);

  const chargerMessages = useCallback(
    async (silencieux = false, signal = null) => {
      if (!isOpen) return;
      if (!reservationId && !produitId) return;

      if (!effectiveToken) {
        if (!silencieux) setErreur('Session expirée : reconnecte-toi pour discuter.');
        return;
      }

      if (isPartnerUser && !reservationId && !clientIdCible) {
        if (!silencieux) {
          setErreur('Sélectionne une conversation client pour ouvrir ce fil.');
        }
        return;
      }

      if (!silencieux) {
        setLoading(true);
        setErreur('');
      }

      try {
        const url = reservationId
          ? `${API_URL}/api/messages/${reservationId}`
          : `${API_URL}/api/messages/produit/${produitId}${
              clientIdCible ? `?clientId=${encodeURIComponent(clientIdCible)}` : ''
            }`;

        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${effectiveToken}` },
          ...(signal ? { signal } : {}),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (!silencieux) {
            setErreur(
              errData?.message || `Impossible de charger la discussion (HTTP ${res.status}).`
            );
          }
          return;
        }

        const data = await res.json();
        const liste = Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.messages)
          ? data.messages
          : Array.isArray(data)
          ? data
          : [];

        setMessages(liste);
        setErreur('');
      } catch (err) {
        if (err?.name === 'AbortError') return;
        if (!silencieux) {
          setErreur('Connexion au serveur impossible. Vérifie ta connexion.');
        }
      } finally {
        if (!silencieux) setLoading(false);
      }
    },
    [isOpen, reservationId, produitId, clientIdCible, isPartnerUser, effectiveToken]
  );

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    chargerMessages(false, controller.signal);
    const interval = setInterval(() => chargerMessages(true), 4000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [isOpen, chargerMessages]);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    prevCountRef.current = messages.length;
  }, [messages]);

  const arreterEnregistrement = useCallback((annuler = false) => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    cancelRecordRef.current = Boolean(annuler);
    if (annuler) {
      audioChunksRef.current = [];
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    if (!isOpen && recording) {
      arreterEnregistrement(true);
    }
  }, [isOpen, recording, arreterEnregistrement]);

  const envoyerMessageTexte = async (e) => {
    e.preventDefault();
    const contenu = texte.trim();
    if (!contenu || sending) return;

    if (!effectiveToken) {
      setErreur('Session expirée : reconnecte-toi pour envoyer un message.');
      return;
    }

    if (isPartnerUser && !reservationId && !clientIdCible) {
      setErreur('clientId requis pour répondre à ce client.');
      return;
    }

    setSending(true);
    setErreur('');

    try {
      const body = {
        contenu,
        ...(reservationId ? { reservationId } : { produitId }),
        ...(isPartnerUser && clientIdCible ? { clientId: clientIdCible } : {}),
      };

      const res = await fetch(`${API_URL}/api/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${effectiveToken}`,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(data?.message || `Échec de l'envoi (HTTP ${res.status}).`);
        return;
      }

      const saved = data?.data ?? data?.message;
      if (saved) {
        setMessages((prev) => [...prev, saved]);
      } else {
        await chargerMessages(true);
      }
      setTexte('');
    } catch {
      setErreur("Impossible d'envoyer le message (serveur injoignable).");
    } finally {
      setSending(false);
    }
  };

  const demarrerEnregistrement = async () => {
    setErreur('');
    if (!effectiveToken) {
      setErreur('Session expirée : reconnecte-toi pour envoyer un vocal.');
      return;
    }
    if (isPartnerUser && !reservationId && !clientIdCible) {
      setErreur('clientId requis pour envoyer un vocal à ce client.');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErreur("Ton navigateur ne supporte pas l'enregistrement vocal.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      cancelRecordRef.current = false;
      recordSecondsRef.current = 0;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (cancelRecordRef.current || audioChunksRef.current.length === 0) return;

        const dureeFinale = recordSecondsRef.current;
        const audioBlob = new Blob(audioChunksRef.current, {
          type: mediaRecorder.mimeType || 'audio/webm',
        });

        setSending(true);
        try {
          const formData = new FormData();
          formData.append('audio', audioBlob, `vocal-${Date.now()}.webm`);
          if (reservationId) {
            formData.append('reservationId', String(reservationId));
          } else if (produitId) {
            formData.append('produitId', String(produitId));
          }
          if (isPartnerUser && clientIdCible) {
            formData.append('clientId', String(clientIdCible));
          }
          formData.append('duree', String(dureeFinale));

          const res = await fetch(`${API_URL}/api/messages/audio`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${effectiveToken}` },
            body: formData,
          });

          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            setErreur(data?.message || `Échec de l'envoi vocal (HTTP ${res.status}).`);
            return;
          }

          const saved = data?.data ?? data?.message;
          if (saved) {
            setMessages((prev) => [...prev, saved]);
          } else {
            await chargerMessages(true);
          }
        } catch {
          setErreur("Erreur réseau pendant l'envoi du message vocal.");
        } finally {
          setSending(false);
        }
      };

      mediaRecorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      setErreur('Accès au microphone refusé. Autorise le micro dans le navigateur.');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-[#071120]/55 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-[#f4f6fa] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#0d1d36] to-[#173056] px-4 py-3.5 text-white shadow-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold ring-1 ring-white/25">
                {getInitiales(nomInterlocuteur)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-semibold">{nomInterlocuteur}</h2>
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                </div>
                <p className="truncate text-[11px] text-white/75">
                  {isPartnerUser ? 'Client intéressé' : 'Partenaire vérifié'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Fermer la messagerie"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm hover:bg-white/20"
            >
              ✕
            </button>
          </div>

          {produit && (
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/10 p-2 backdrop-blur-sm">
              {produit.image || produit.imageUrl ? (
                <img
                  src={resolveMediaUrl(produit.image || produit.imageUrl)}
                  alt={produit.nom || 'Produit'}
                  className="h-10 w-10 rounded-lg object-cover ring-1 ring-white/20"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 text-base">
                  🛍️
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">
                  {produit.nom || 'Article'}
                </p>
                {produit.prix != null && (
                  <p className="text-[11px] text-amber-300">
                    {Number(produit.prix).toLocaleString('fr-FR')} FCFA
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {loading && (
            <div className="flex justify-center py-6">
              <span className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-slate-500 shadow-sm">
                Chargement de la conversation…
              </span>
            </div>
          )}

          {!loading && messages.length === 0 && !erreur && (
            <div className="mx-auto mt-10 max-w-xs rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
              <p className="text-2xl">💬</p>
              <p className="mt-2 text-sm font-semibold text-[#10213b]">Démarre la discussion</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Écris un message ou envoie un vocal au sujet de ce produit.
              </p>
            </div>
          )}

          {messages.map((msg, idx) => {
            const exp = msg.expediteur || null;
            const senderId = exp?.id ?? msg.senderId ?? null;
            const isMe =
              currentUserId != null &&
              senderId != null &&
              String(senderId) === String(currentUserId);

            const roleRaw = exp?.role || '';
            const roleLabel =
              roleRaw === 'partenaire' ||
              roleRaw === 'prestataire' ||
              roleRaw === 'vendeur' ||
              roleRaw === 'fournisseur'
                ? 'Partenaire'
                : roleRaw === 'client'
                ? 'Client'
                : isMe
                ? isPartnerUser
                  ? 'Partenaire'
                  : 'Client'
                : isPartnerUser
                ? 'Client'
                : 'Partenaire';

            const auteurNom = isMe ? currentUserName : exp?.nom || nomInterlocuteur;
            const audioSrc = resolveMediaUrl(msg.audioUrl || msg.url);
            const isAudio = msg.type === 'audio' || Boolean(audioSrc);

            return (
              <div
                key={msg.id || idx}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-1 flex items-center gap-1.5 px-1 text-[10px]">
                  <span className="font-semibold text-slate-700">
                    {isMe ? 'Vous' : auteurNom}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-medium ${
                      roleLabel === 'Partenaire'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {roleLabel}
                  </span>
                  <span className="text-slate-400">{formatHeure(msg.createdAt)}</span>
                </div>

                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                    isMe
                      ? 'rounded-tr-sm bg-[#10213b] text-white'
                      : 'rounded-tl-sm border border-slate-200/80 bg-white text-slate-800'
                  }`}
                >
                  {isAudio ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] opacity-85">
                        <span>🎙️ Message vocal</span>
                        {msg.duree ? <span>{formatDuree(msg.duree)}</span> : null}
                      </div>
                      {audioSrc ? (
                        <audio controls preload="metadata" src={audioSrc} className="h-9 w-60 max-w-full" />
                      ) : (
                        <p className="text-xs italic opacity-75">Audio indisponible sur le serveur.</p>
                      )}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.contenu}</p>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {erreur && (
          <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
            {erreur}
          </div>
        )}

        <div className="border-t border-slate-200 bg-white p-3">
          {recording ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />
                <span className="text-xs font-semibold text-red-700">
                  Enregistrement… {formatDuree(recordSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => arreterEnregistrement(true)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-white"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => arreterEnregistrement(false)}
                  disabled={sending}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
                >
                  Envoyer
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={envoyerMessageTexte} className="flex items-center gap-2">
              <button
                type="button"
                onClick={demarrerEnregistrement}
                disabled={sending}
                title="Envoyer un message vocal"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-base text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                🎙️
              </button>
              <input
                type="text"
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder="Écrire un message…"
                className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#10213b] focus:bg-white"
              />
              <button
                type="submit"
                disabled={sending || !texte.trim()}
                className="rounded-full bg-[#10213b] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#193258] disabled:opacity-45"
              >
                {sending ? '…' : 'Envoyer'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}