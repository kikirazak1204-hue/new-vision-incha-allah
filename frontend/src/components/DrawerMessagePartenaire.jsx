import React, { useState, useRef, useEffect, useCallback } from 'react';

const API_URL = (
  import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com'
).replace(/\/$/, '');

const QUICK_REPLIES_PARTNER = [
  'Bonjour, je suis disponible pour ce besoin à Niamey.',
  'Pouvez-vous préciser votre quartier et un repère ?',
  'Je peux passer dans 30 minutes pour vérifier.',
  'Devis transparent après constat sur place.',
];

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
  conversations = [],
  onSelectConversation,
}) {
  const isOpen = Boolean(ouvert ?? open);
  const handleClose = onFermer ?? onClose;

  const effectiveToken =
    token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);

  const currentUserId = userId ?? user?.id ?? user?._id ?? user?.userId ?? null;
  const currentUserName = user?.nom ?? user?.name ?? user?.prenom ?? 'Vous';

  const produitId = produit?.id ?? produit?._id ?? produit?.produitId ?? null;
  const fournisseurUserId = produit?.fournisseur?.userId ?? produit?.fournisseurUserId ?? null;

  const [selectedClientId, setSelectedClientId] = useState(
    clientIdProp ?? interlocuteur?.id ?? interlocuteur?.clientId ?? null
  );

  useEffect(() => {
    const nextClient = clientIdProp ?? interlocuteur?.id ?? interlocuteur?.clientId ?? null;
    if (nextClient != null) {
      setSelectedClientId(nextClient);
    }
  }, [clientIdProp, interlocuteur?.id, interlocuteur?.clientId, reservationId, produitId]);

  const clientIdExterne = selectedClientId ?? clientIdProp ?? interlocuteur?.id ?? interlocuteur?.clientId ?? null;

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

  const activeConvObj = Array.isArray(conversations)
    ? conversations.find(
        (c) =>
          String(c.clientId ?? c.id ?? '') === String(clientIdCible ?? '') ||
          (reservationId && String(c.reservationId ?? '') === String(reservationId))
      )
    : null;

  const nomInterlocuteur =
    activeConvObj?.clientNom ??
    activeConvObj?.nom ??
    interlocuteur?.nom ??
    produit?.fournisseur?.nom ??
    produit?.partenaireNom ??
    produit?.vendeurNom ??
    (isPartnerUser ? 'Client' : 'Partenaire Kanari');

  const telephoneInterlocuteur =
    activeConvObj?.telephone ??
    activeConvObj?.clientTelephone ??
    interlocuteur?.telephone ??
    interlocuteur?.phone ??
    '';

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
          setErreur('Choisis un client dans la liste ci-dessus pour afficher ses messages.');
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

        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('kanari-messages-seen', {
              detail: { reservationId, produitId, clientId: clientIdCible },
            })
          );
        }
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

  const envoyerContenuTexte = async (contenuBrut) => {
    const contenu = String(contenuBrut || '').trim();
    if (!contenu || sending) return;

    if (!effectiveToken) {
      setErreur('Session expirée : reconnecte-toi pour envoyer un message.');
      return;
    }

    if (isPartnerUser && !reservationId && !clientIdCible) {
      setErreur('Choisis un client avant de répondre.');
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

  const envoyerMessageTexte = async (e) => {
    e.preventDefault();
    await envoyerContenuTexte(texte);
  };

  const demarrerEnregistrement = async () => {
    setErreur('');
    if (!effectiveToken) {
      setErreur('Session expirée : reconnecte-toi pour envoyer un vocal.');
      return;
    }
    if (isPartnerUser && !reservationId && !clientIdCible) {
      setErreur('Choisis un client pour envoyer un vocal.');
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

  const nonLusCount = messages.filter((m) => {
    const exp = m.expediteur || null;
    const senderId = exp?.id ?? m.senderId ?? null;
    const isMe =
      currentUserId != null &&
      senderId != null &&
      String(senderId) === String(currentUserId);
    return !isMe && m.lu === false;
  }).length;

  return (
    <div
      className="fixed inset-0 z-[95] flex justify-end bg-[#071120]/60 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col bg-[#f4f6fa] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête haute visibilité */}
        <div className="bg-gradient-to-r from-[#061A3A] to-[#123D72] px-4 py-3.5 text-white shadow-md">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F2B632] text-sm font-black text-[#061A3A] ring-2 ring-white/30">
                {getInitiales(nomInterlocuteur)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-sm font-bold">{nomInterlocuteur}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {isPartnerUser ? 'Espace Partenaire' : 'Client'}
                  </span>
                  {nonLusCount > 0 && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-[#061A3A]">
                      {nonLusCount} nouveau{nonLusCount > 1 ? 'x' : ''}
                    </span>
                  )}
                </div>
                <p className="truncate text-[11px] text-amber-100/85">
                  {telephoneInterlocuteur
                    ? `Tél : ${telephoneInterlocuteur}`
                    : reservationId
                    ? `Mission / Réservation #${reservationId}`
                    : 'Messagerie directe Kanari Service'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => chargerMessages(false)}
                disabled={loading}
                title="Actualiser la conversation"
                className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/20 disabled:opacity-50"
              >
                ↻
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Fermer la messagerie"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-sm hover:bg-white/20"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Sélecteur de conversations clients pour le partenaire */}
          {isPartnerUser && Array.isArray(conversations) && conversations.length > 0 && (
            <div className="mt-3">
              <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-amber-200/90">
                Clients en attente de réponse ({conversations.length})
              </label>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {conversations.map((conv) => {
                  const cid = conv.clientId ?? conv.id;
                  const active = String(cid) === String(clientIdCible ?? '');
                  return (
                    <button
                      key={`${cid}-${conv.reservationId || ''}`}
                      type="button"
                      onClick={() => {
                        setSelectedClientId(cid);
                        onSelectConversation?.(conv);
                      }}
                      className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[#F2B632] text-[#061A3A] shadow-sm'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      <span>{conv.clientNom || conv.nom || `Client #${cid}`}</span>
                      {Number(conv.unreadCount || 0) > 0 && (
                        <span className="ml-1.5 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {conv.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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

        {/* Fil de messages */}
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
              <p className="mt-2 text-sm font-semibold text-[#10213b]">
                {isPartnerUser ? 'Aucun message encore' : 'Démarre la discussion'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                {isPartnerUser
                  ? 'Les messages envoyés par ce client apparaîtront ici en temps réel.'
                  : 'Écris un message ou envoie un vocal au sujet de ce produit.'}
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
                      : 'rounded-tl-sm border-2 border-amber-200/80 bg-white text-slate-900'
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

        {/* Réponses rapides pour le partenaire */}
        {isPartnerUser && !recording && (
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50 px-3 py-2">
            {QUICK_REPLIES_PARTNER.map((rep) => (
              <button
                key={rep}
                type="button"
                disabled={sending}
                onClick={() => envoyerContenuTexte(rep)}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 transition hover:border-[#061A3A] hover:text-[#061A3A] disabled:opacity-50"
              >
                {rep}
              </button>
            ))}
          </div>
        )}

        {/* Zone de saisie */}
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
                placeholder={
                  isPartnerUser
                    ? `Répondre à ${nomInterlocuteur}…`
                    : 'Écrire un message…'
                }
                className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#10213b] focus:bg-white"
              />
              <button
                type="submit"
                disabled={sending || !texte.trim()}
                className="rounded-full bg-[#10213b] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#193258] disabled:opacity-45"
              >
                {sending ? '…' : 'Répondre'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}