import React, { useMemo, useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePanier } from '../../context/PanierContext';
import { creerCommande } from '../../util/paiementsApi';

const API_URL = (
  import.meta.env?.VITE_API_URL || 'https://newvision-backend.onrender.com'
).replace(/\/+$/, '');

const getImageUrl = (imageSrc) => {
  if (!imageSrc) return null;

  if (typeof imageSrc === 'object') {
    const candidate =
      imageSrc.url || imageSrc.secure_url || imageSrc.path || imageSrc.src;
    return candidate ? getImageUrl(candidate) : null;
  }

  if (typeof imageSrc !== 'string') return null;
  const trimmed = imageSrc.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  const cleanPath = trimmed.replace(/^\/+/, '');
  return cleanPath.startsWith('uploads/')
    ? `${API_URL}/${cleanPath}`
    : `${API_URL}/uploads/${cleanPath}`;
};

const getItemImage = (item) => {
  if (!item) return null;
  const candidates = [
    item.image,
    item.photo,
    item.imageUrl,
    item.image_url,
    item.thumbnail,
    Array.isArray(item.images) ? item.images[0] : null,
    item.produit?.image,
    item.produit?.imageUrl,
  ];
  for (const c of candidates) {
    const url = getImageUrl(c);
    if (url) return url;
  }
  return null;
};

const getItemUnitPrice = (item) => {
  const raw =
    item?.prix ??
    item?.prixUnitaire ??
    item?.price ??
    item?.montant ??
    item?.tarif ??
    0;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : 0;
};

const getItemQty = (item) => {
  const raw = item?.quantite ?? item?.qte ?? item?.qty ?? item?.quantity ?? 1;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : 1;
};

const getItemIdentifier = (item, idx = 0) =>
  item?.cartKey ??
  item?.id ??
  item?._id ??
  item?.produitId ??
  item?.serviceId ??
  item?.code ??
  item?.nom ??
  `item-${idx}`;

const isServiceItem = (item) => {
  if (!item) return false;
  if (item.serviceId || item.type === 'service' || item.type === 'reservation') {
    return true;
  }
  const cat = String(item.categorie || item.category || '').toLowerCase();
  return cat.includes('service') || cat.includes('prestation');
};

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const MODES_LIVRAISON = [
  {
    id: 'retrait',
    icon: '🏪',
    titre: 'Je récupère moi-même',
    badge: '0 FCFA',
    messageClient: 'Retrait direct chez le partenaire, sans frais Kanari.',
    statutFrais: 'aucun',
    requiresAdresse: false,
  },
  {
    id: 'livreur_client',
    icon: '🛵',
    titre: 'J’ai mon propre livreur',
    badge: 'À votre charge',
    messageClient: 'Votre coursier ou proche récupère la commande pour vous.',
    statutFrais: 'aucun',
    requiresAdresse: true,
  },
  {
    id: 'kanari',
    icon: '🚚',
    titre: 'Livraison par Kanari',
    badge: 'À définir',
    messageClient:
      'Équipe Kanari — les frais de transport sont confirmés avant validation finale.',
    statutFrais: 'a_definir',
    requiresAdresse: true,
  },
];

export default function PanierPage() {
  const navigate = useNavigate();

  const {
    panier = [],
    totalPanier = 0,
    modifierQuantite,
    retirerDuPanier,
    viderPanier,
  } = usePanier();

  const [devise, setDevise] = useState('FCFA');

  // Livraison & coordonnées
  const [modeLivraison, setModeLivraison] = useState('kanari');
  const [adresse, setAdresse] = useState('');
  const [telephone, setTelephone] = useState('');

  // Détails optionnels pour services
  const [dateSouhaitee, setDateSouhaitee] = useState('');
  const [creneauHoraire, setCreneauHoraire] = useState('matin');
  const [detailsBesoin, setDetailsBesoin] = useState('');

  // Vocal autonome (peut à lui seul valider l'envoi)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [audioBase64, setAudioBase64] = useState('');
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [brokenImages, setBrokenImages] = useState({});
  const [derniereCommande, setDerniereCommande] = useState(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const tauxConversion = {
    FCFA: 1,
    EUR: 1 / 655.95,
    USD: 1 / 600,
  };

  const symbolesDevise = {
    FCFA: 'FCFA',
    EUR: '€',
    USD: '$',
  };

  const formatPrix = (prixEnFCFA) => {
    const montant = (Number(prixEnFCFA) || 0) * tauxConversion[devise];
    return devise === 'FCFA'
      ? `${Math.round(montant).toLocaleString('fr-FR')} FCFA`
      : `${montant.toFixed(2)} ${symbolesDevise[devise]}`;
  };

  const formatDuration = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const { produitsPanier, servicesPanier } = useMemo(() => {
    const produits = [];
    const services = [];
    panier.forEach((item, idx) => {
      if (isServiceItem(item)) services.push({ item, idx });
      else produits.push({ item, idx });
    });
    return { produitsPanier: produits, servicesPanier: services };
  }, [panier]);

  const hasProduits = produitsPanier.length > 0;
  const hasServices = servicesPanier.length > 0;
  const totalUnites = panier.reduce((acc, item) => acc + getItemQty(item), 0);
  const hasVocal = Boolean(audioBlob && audioBase64);

  const livraisonActive = useMemo(
    () =>
      MODES_LIVRAISON.find((m) => m.id === modeLivraison) || MODES_LIVRAISON[0],
    [modeLivraison]
  );

  const fraisLivraisonLabel =
    livraisonActive.statutFrais === 'a_definir'
      ? 'À définir'
      : formatPrix(0);

  const startRecording = async () => {
    setErreur('');
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErreur(
        'Micro indisponible sur ce navigateur. Saisissez votre numéro ci-dessous.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) clearInterval(timerRef.current);

        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (audioUrl) URL.revokeObjectURL(audioUrl);

        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        try {
          const b64 = await blobToBase64(blob);
          setAudioBase64(b64);
        } catch {
          setErreur('Impossible de préparer le vocal.');
        }
        setIsRecording(false);
      };

      recorder.start();
      setRecordingSeconds(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErreur('Autorisez le microphone pour envoyer votre commande par vocal.');
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const supprimerVocal = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl('');
    setAudioBase64('');
    setRecordingSeconds(0);
  };

  const handleContinuer = async () => {
    if (!panier.length || envoi) return;
    setErreur('');

    const digitsTel = telephone.replace(/\D/g, '');

    // Le vocal peut à lui seul valider et envoyer la commande
    if (!hasVocal && digitsTel.length < 8) {
      setErreur(
        'Enregistrez un message vocal (quartier + numéro) ou saisissez votre téléphone.'
      );
      return;
    }

    if (livraisonActive.requiresAdresse && !adresse.trim() && !hasVocal) {
      setErreur(
        'Indiquez votre quartier / repère ou enregistrez un message vocal.'
      );
      return;
    }

    setEnvoi(true);
    try {
      const itemsToSend = (hasProduits ? produitsPanier : servicesPanier).map(
        ({ item, idx }) => ({
          produitId:
            item.produitId ||
            item.id ||
            item._id ||
            getItemIdentifier(item, idx),
          quantite: getItemQty(item),
        })
      );

      const r = await creerCommande({
        produits: itemsToSend,
        modeLivraison: livraisonActive.id,
        statutFraisLivraison: livraisonActive.statutFrais,
        fraisLivraison: 0,
        adresseLivraison:
          adresse.trim() || (hasVocal ? 'Voir message vocal' : null),
        telephoneLivraison: telephone.trim() || (hasVocal ? 'VOCAL' : ''),
        messageVocal: hasVocal ? audioBase64 : null,
        dateSouhaitee: dateSouhaitee || null,
        creneauHoraire: hasServices ? creneauHoraire : null,
        detailsBesoin: detailsBesoin.trim() || null,
      });

      const payload = {
        commandeId: r.commandeId,
        codeConfirmation: r.codeConfirmation,
        modeLivraison: r.modeLivraison || livraisonActive.id,
        statutFraisLivraison:
          r.statutFraisLivraison || livraisonActive.statutFrais,
        hasVocal,
        messageVocal: hasVocal ? audioBase64 : null,
      };

      setDerniereCommande(payload);
      viderPanier();

      // Preuve de paiement toujours sur /paiement (jamais de redirection vers /reservation)
      navigate('/paiement', { state: payload });
    } catch (e) {
      setErreur(e.message || 'Impossible de valider la commande.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] pb-20 font-sans text-[#10233f]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#071a33] text-white shadow-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm font-semibold text-slate-300 transition hover:text-[#d8b86a]"
          >
            <span className="text-xl">←</span>
            Retour
          </button>

          <div className="text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#d8b86a]">
              Kanari Service
            </p>
            <h1 className="text-lg font-black tracking-wide sm:text-xl">
              MON PANIER
            </h1>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
            {['FCFA', 'EUR', 'USD'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDevise(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  devise === m
                    ? 'bg-[#d8b86a] text-[#071a33]'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10">
        {derniereCommande?.codeConfirmation && (
          <div className="mb-6 rounded-2xl border border-[#d8b86a] bg-[#fffaf0] p-4 text-sm text-[#10233f] shadow-sm">
            <p className="font-black">
              Commande #{derniereCommande.commandeId} enregistrée — Code :{' '}
              <span className="rounded bg-[#10233f] px-2.5 py-1 font-mono tracking-widest text-[#d8b86a]">
                {derniereCommande.codeConfirmation}
              </span>
            </p>
          </div>
        )}

        <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a4853e]">
              Commande rapide
            </p>
            <h2 className="mt-1 text-2xl font-black text-[#10233f] sm:text-3xl">
              Votre panier Kanari
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Choisissez la livraison ou envoyez directement par message vocal.
            </p>
          </div>

          {panier.length > 0 && (
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#d8b86a]/50 bg-[#fffaf0] px-4 py-2 text-xs font-bold text-[#8a6c2c]">
              {hasProduits && <span>{produitsPanier.length} produit(s)</span>}
              {hasProduits && hasServices && <span>•</span>}
              {hasServices && <span>{servicesPanier.length} service(s)</span>}
              <span>•</span>
              <span>
                {totalUnites} unité{totalUnites > 1 ? 's' : ''}
              </span>
            </div>
          )}
        </div>

        {panier.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#edf2f8] text-4xl">
              🛍️
            </div>
            <h3 className="text-xl font-black text-[#10233f]">
              Votre panier est vide
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
              Ajoutez un produit ou un service pour lancer votre commande.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="mt-6 rounded-xl bg-[#102b4d] px-7 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-[#173b64]"
            >
              Découvrir Kanari
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-3">
            {/* Liste des articles — images mises en avant */}
            <section className="space-y-5 lg:col-span-2">
              {hasProduits && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
                    <span className="text-xs font-black uppercase tracking-wider text-[#10233f]">
                      Articles ({produitsPanier.length})
                    </span>
                    <span className="rounded-full bg-[#102b4d]/10 px-3 py-1 text-[11px] font-bold text-[#102b4d]">
                      Produit
                    </span>
                  </div>

                  {produitsPanier.map(({ item, idx }) => {
                    const itemId = getItemIdentifier(item, idx);
                    const unitPrice = getItemUnitPrice(item);
                    const qty = getItemQty(item);
                    const lineTotal = unitPrice * qty;
                    const fullImageUrl = getItemImage(item);
                    const imageKey = `prod-${String(itemId)}-${idx}`;
                    const showImage =
                      Boolean(fullImageUrl) && !brokenImages[imageKey];

                    return (
                      <article
                        key={imageKey}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#d8b86a] sm:p-5"
                      >
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-4">
                            <div className="relative flex h-28 w-28 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-[#f8fafc] shadow-inner">
                              {showImage ? (
                                <img
                                  src={fullImageUrl}
                                  alt={item.nom || item.name || 'Produit'}
                                  className="h-full w-full object-cover"
                                  onError={() =>
                                    setBrokenImages((prev) => ({
                                      ...prev,
                                      [imageKey]: true,
                                    }))
                                  }
                                />
                              ) : (
                                <span className="text-4xl">📦</span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <h3 className="break-words text-base font-extrabold text-[#10233f]">
                                {item.nom || item.name || 'Produit Kanari'}
                              </h3>
                              <p className="mt-1 text-xs text-slate-500">
                                Prix unitaire :{' '}
                                <span className="font-bold text-[#a4853e]">
                                  {formatPrix(unitPrice)}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:border-0 sm:pt-0">
                            <div className="flex items-center rounded-xl border border-slate-200 bg-[#f8fafc] p-1">
                              <button
                                type="button"
                                aria-label="Diminuer"
                                onClick={() =>
                                  modifierQuantite(itemId, Math.max(1, qty - 1))
                                }
                                className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-[#10233f] hover:bg-slate-200/70"
                              >
                                −
                              </button>
                              <span className="w-9 text-center text-sm font-black">
                                {qty}
                              </span>
                              <button
                                type="button"
                                aria-label="Augmenter"
                                onClick={() =>
                                  modifierQuantite(itemId, qty + 1)
                                }
                                className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-[#10233f] hover:bg-slate-200/70"
                              >
                                +
                              </button>
                            </div>

                            <div className="min-w-[105px] text-right">
                              <p className="text-sm font-black text-[#10233f]">
                                {formatPrix(lineTotal)}
                              </p>
                              <button
                                type="button"
                                onClick={() => retirerDuPanier(itemId)}
                                className="mt-1.5 text-xs font-semibold text-red-500 hover:text-red-700"
                              >
                                Retirer
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {hasServices && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between rounded-2xl border border-[#d8b86a]/40 bg-[#fffaf0] px-5 py-3.5">
                    <span className="text-xs font-black uppercase tracking-wider text-[#8a6c2c]">
                      Services ({servicesPanier.length})
                    </span>
                    <span className="rounded-full bg-[#d8b86a]/25 px-3 py-1 text-[11px] font-bold text-[#8a6c2c]">
                      Commande directe
                    </span>
                  </div>

                  {servicesPanier.map(({ item, idx }) => {
                    const itemId = getItemIdentifier(item, idx);
                    const unitPrice = getItemUnitPrice(item);
                    const fullImageUrl = getItemImage(item);
                    const imageKey = `srv-${String(itemId)}-${idx}`;
                    const showImage =
                      Boolean(fullImageUrl) && !brokenImages[imageKey];

                    return (
                      <article
                        key={imageKey}
                        className="flex items-center justify-between gap-4 rounded-2xl border border-[#d8b86a]/30 bg-white p-4 shadow-sm sm:p-5"
                      >
                        <div className="flex min-w-0 items-center gap-4">
                          <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-[#f8fafc]">
                            {showImage ? (
                              <img
                                src={fullImageUrl}
                                alt={item.nom || item.titre || 'Service'}
                                className="h-full w-full object-cover"
                                onError={() =>
                                  setBrokenImages((prev) => ({
                                    ...prev,
                                    [imageKey]: true,
                                  }))
                                }
                              />
                            ) : (
                              <span className="text-3xl">🛠️</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="break-words font-extrabold text-[#10233f]">
                              {item.nom || item.titre || 'Service Kanari'}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500">
                              {unitPrice > 0
                                ? `Estimation : ${formatPrix(unitPrice)}`
                                : 'Intervention sur place'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => retirerDuPanier(itemId)}
                          className="text-xs font-semibold text-red-500 hover:text-red-700"
                        >
                          Retirer
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={viderPanier}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                >
                  Vider le panier
                </button>
              </div>
            </section>

            {/* Colonne validation : Vocal + Livraison + Envoi */}
            <aside className="lg:sticky lg:top-24">
              <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-[#102b4d] px-6 py-5 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#d8b86a]">
                    Validation express
                  </p>
                  <h3 className="mt-1 text-lg font-black">Récapitulatif</h3>
                </div>

                <div className="space-y-5 p-5 sm:p-6">
                  {/* Vocal autonome */}
                  <div className="rounded-2xl border border-[#d8b86a] bg-[#fffaf0] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-[#8a6c2c]">
                        🎤 Vocal autonome
                      </span>
                      {hasVocal && (
                        <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                          Prêt à envoyer
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      Dites votre quartier et votre numéro : le vocal suffit pour
                      valider l&apos;envoi sans écrire.
                    </p>

                    <div className="mt-3 space-y-2">
                      {!isRecording ? (
                        <button
                          type="button"
                          onClick={startRecording}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#071a33] px-4 py-3 text-sm font-black text-[#d8b86a] transition hover:bg-[#102b4d]"
                        >
                          <span>🎤</span>
                          <span>
                            {hasVocal
                              ? 'Refaire le vocal'
                              : 'Enregistrer un vocal'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-sm font-black text-white"
                        >
                          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-white" />
                          <span>Arrêter ({formatDuration(recordingSeconds)})</span>
                        </button>
                      )}

                      {audioUrl && !isRecording && (
                        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
                          <audio controls src={audioUrl} className="h-9 w-full" />
                          <button
                            type="button"
                            onClick={supprimerVocal}
                            className="text-xs font-semibold text-red-500 hover:text-red-700"
                          >
                            Supprimer le vocal
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Choix de livraison clair pour le client */}
                  <div className="space-y-2.5 border-t border-dashed border-slate-200 pt-5">
                    <h4 className="text-sm font-extrabold text-[#10233f]">
                      Mode de livraison
                    </h4>

                    {MODES_LIVRAISON.map((m) => {
                      const active = modeLivraison === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setModeLivraison(m.id)}
                          className={`w-full rounded-xl border p-3.5 text-left transition ${
                            active
                              ? 'border-[#102b4d] bg-[#102b4d]/5 ring-2 ring-[#d8b86a]/50'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#10233f]">
                              {m.icon} {m.titre}
                            </span>
                            <span className="rounded-full bg-[#fffaf0] px-2.5 py-0.5 text-[10px] font-bold text-[#8a6c2c]">
                              {m.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-4 text-slate-500">
                            {m.messageClient}
                          </p>
                        </button>
                      );
                    })}

                    {livraisonActive.requiresAdresse && (
                      <label className="mt-3 block">
                        <span className="mb-1 block text-xs font-semibold text-slate-600">
                          Quartier / repère{' '}
                          {hasVocal ? '(optionnel avec vocal)' : ''}
                        </span>
                        <input
                          value={adresse}
                          onChange={(e) => setAdresse(e.target.value)}
                          placeholder="Ex. Plateau, Terminus, Kalley..."
                          className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm text-[#10233f] outline-none focus:border-[#c5a45b]"
                        />
                      </label>
                    )}
                  </div>

                  {/* Téléphone (optionnel si vocal) */}
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-600">
                      Téléphone {hasVocal ? '(optionnel avec vocal)' : ''}
                    </span>
                    <input
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      placeholder="Ex. 90 00 00 00"
                      inputMode="tel"
                      className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm text-[#10233f] outline-none focus:border-[#c5a45b]"
                    />
                  </label>

                  {hasServices && (
                    <details className="rounded-xl border border-slate-200 bg-[#f8fafc] p-3.5 text-xs">
                      <summary className="cursor-pointer font-bold text-[#10233f]">
                        Préciser date / créneau (optionnel)
                      </summary>
                      <div className="mt-3 space-y-2.5">
                        <input
                          type="date"
                          value={dateSouhaitee}
                          onChange={(e) => setDateSouhaitee(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                        <select
                          value={creneauHoraire}
                          onChange={(e) => setCreneauHoraire(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                        >
                          <option value="matin">Matin (08h - 12h)</option>
                          <option value="apres_midi">Après-midi (14h - 18h)</option>
                          <option value="flexible">Flexible</option>
                        </select>
                        <textarea
                          rows={2}
                          value={detailsBesoin}
                          onChange={(e) => setDetailsBesoin(e.target.value)}
                          placeholder="Repère ou urgence..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    </details>
                  )}

                  {erreur && (
                    <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-xs font-semibold text-red-600">
                      {erreur}
                    </p>
                  )}

                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Livraison</span>
                      <span className="font-bold text-[#8a6c2c]">
                        {fraisLivraisonLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#10233f]">Total</span>
                      <span className="text-xl font-black text-[#a4853e]">
                        {formatPrix(totalPanier)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleContinuer}
                    disabled={envoi}
                    className="w-full rounded-xl bg-gradient-to-r from-[#102b4d] to-[#173d66] px-5 py-4 text-sm font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
                  >
                    {envoi
                      ? 'Envoi en cours...'
                      : hasVocal
                        ? 'Envoyer avec mon vocal →'
                        : 'Continuer vers le paiement →'}
                  </button>
                </div>
              </section>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}