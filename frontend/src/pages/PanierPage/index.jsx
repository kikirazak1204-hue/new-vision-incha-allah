import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePanier } from '../../context/PanierContext';
import { creerCommande } from '../../util/paiementsApi';

const API_URL = (
  import.meta.env?.VITE_API_URL || 'https://newvision-backend.onrender.com'
).replace(/\/+$/, '');

const getImageUrl = (imageSrc) => {
  if (!imageSrc || typeof imageSrc !== 'string') return null;

  if (
    imageSrc.startsWith('http://') ||
    imageSrc.startsWith('https://') ||
    imageSrc.startsWith('data:')
  ) {
    return imageSrc;
  }

  const cleanPath = imageSrc.replace(/^\/+/, '');
  return cleanPath.startsWith('uploads/')
    ? `${API_URL}/${cleanPath}`
    : `${API_URL}/uploads/${cleanPath}`;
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

const MODES_LIVRAISON = [
  {
    id: 'retrait',
    titre: 'Retrait sur place',
    desc: 'Vous récupérez chez le partenaire (0 FCFA).',
    badge: 'Gratuit',
  },
  {
    id: 'livreur_client',
    titre: 'Livreur du client',
    desc: 'Votre propre coursier assure le transport.',
    badge: 'À votre charge',
  },
  {
    id: 'kanari',
    titre: 'Livraison Kanari',
    desc: 'Prise en charge par Kanari — frais à définir.',
    badge: 'À définir',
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

  // Champs Commande (produits)
  const [modeLivraison, setModeLivraison] = useState('retrait');
  const [adresse, setAdresse] = useState('');
  const [telephone, setTelephone] = useState('');

  // Champs Réservation (services)
  const [dateSouhaitee, setDateSouhaitee] = useState('');
  const [creneauHoraire, setCreneauHoraire] = useState('matin');
  const [detailsBesoin, setDetailsBesoin] = useState('');

  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [brokenImages, setBrokenImages] = useState({});
  const [derniereCommande, setDerniereCommande] = useState(null);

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

  const fraisLivraisonLabel = useMemo(() => {
    if (!hasProduits) return '—';
    if (modeLivraison === 'kanari') return 'À définir';
    return formatPrix(0);
  }, [hasProduits, modeLivraison, devise]);

  const handleContinuer = async () => {
    if (!panier.length || envoi) return;
    setErreur('');

    const digitsTel = telephone.replace(/\D/g, '');
    if (digitsTel.length < 8) {
      setErreur('Veuillez renseigner un numéro de téléphone valide.');
      return;
    }

    if (hasProduits && modeLivraison !== 'retrait' && !adresse.trim()) {
      setErreur(
        'Veuillez indiquer une adresse de livraison (quartier, rue, repère).'
      );
      return;
    }

    if (hasServices && !dateSouhaitee) {
      setErreur('Veuillez choisir une date souhaitée pour votre réservation.');
      return;
    }

    // Si uniquement des réservations de service, on oriente vers le formulaire global
    if (!hasProduits && hasServices) {
      const premierService = servicesPanier[0]?.item;
      navigate('/reservation', {
        state: {
          services: servicesPanier.map(({ item }) => item),
          dateIntervention: dateSouhaitee,
          heureIntervention: creneauHoraire,
          telephone: telephone.trim(),
          adresse: adresse.trim(),
          besoin: detailsBesoin.trim(),
          serviceNom: premierService?.nom || 'Service Kanari',
        },
      });
      return;
    }

    setEnvoi(true);
    try {
      const r = await creerCommande({
        produits: produitsPanier.map(({ item, idx }) => ({
          produitId:
            item.produitId ||
            item.id ||
            item._id ||
            getItemIdentifier(item, idx),
          quantite: getItemQty(item),
        })),
        modeLivraison,
        fraisLivraison: 0,
        adresseLivraison: adresse.trim() || null,
        telephoneLivraison: telephone.trim(),
      });

      const payload = {
        commandeId: r.commandeId,
        codeConfirmation: r.codeConfirmation,
        modeLivraison: r.modeLivraison || modeLivraison,
        statutFraisLivraison:
          r.statutFraisLivraison ||
          (modeLivraison === 'kanari' ? 'a_definir' : 'aucun'),
      };

      setDerniereCommande(payload);
      viderPanier();

      navigate('/paiement', {
        state: payload,
      });
    } catch (e) {
      setErreur(e.message || 'Impossible de créer la commande.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] pb-16 font-sans text-[#10233f]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#071a33] text-white shadow-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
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

          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
            {['FCFA', 'EUR', 'USD'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDevise(m)}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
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

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        {derniereCommande?.codeConfirmation && (
          <div className="mb-6 rounded-2xl border border-[#d8b86a] bg-[#fffaf0] p-4 text-sm text-[#10233f] shadow-sm">
            <p className="font-black">
              Commande #{derniereCommande.commandeId} enregistrée — Code de remise :{' '}
              <span className="rounded bg-[#10233f] px-2.5 py-1 font-mono tracking-widest text-[#d8b86a]">
                {derniereCommande.codeConfirmation}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Communiquez ce code uniquement au moment de la réception des articles.
              {derniereCommande.statutFraisLivraison === 'a_definir' &&
                ' Les frais de livraison Kanari seront confirmés avant validation finale.'}
            </p>
          </div>
        )}

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a4853e]">
              Votre sélection
            </p>
            <h2 className="text-2xl font-black text-[#10233f] sm:text-3xl">
              Votre panier Kanari
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Les commandes produits et les réservations de services sont traitées selon leurs propres règles.
            </p>
          </div>

          {panier.length > 0 && (
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#d8b86a]/40 bg-[#fffaf0] px-4 py-2 text-xs font-bold text-[#8a6c2c]">
              {hasProduits && <span>{produitsPanier.length} produit(s)</span>}
              {hasProduits && hasServices && <span className="text-slate-300">|</span>}
              {hasServices && <span>{servicesPanier.length} service(s)</span>}
              <span className="text-slate-300">|</span>
              {totalUnites} unité{totalUnites > 1 ? 's' : ''}
            </div>
          )}
        </div>

        {panier.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-[2rem] border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#edf2f8] text-4xl">
              🛍️
            </div>
            <h3 className="text-xl font-black text-[#10233f]">
              Votre panier est vide
            </h3>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-500">
              Découvrez les produits et services disponibles sur Kanari.
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="mt-7 rounded-xl bg-[#102b4d] px-7 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-[#173b64]"
            >
              Découvrir Kanari
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-3">
            <section className="space-y-6 lg:col-span-2">
              {hasProduits && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <span className="inline-block rounded-full bg-[#102b4d]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#102b4d]">
                      Commande — Livraison / Retrait
                    </span>
                    <h3 className="mt-1.5 font-extrabold text-[#10233f]">
                      Articles à commander
                    </h3>
                  </div>

                  {produitsPanier.map(({ item, idx }) => {
                    const itemId = getItemIdentifier(item, idx);
                    const unitPrice = getItemUnitPrice(item);
                    const qty = getItemQty(item);
                    const lineTotal = unitPrice * qty;
                    const rawImage =
                      item.image || item.photo || item.imageUrl || item.image_url;
                    const fullImageUrl = getImageUrl(rawImage);
                    const imageKey = `prod-${String(itemId)}-${idx}`;
                    const showImage = Boolean(fullImageUrl) && !brokenImages[imageKey];

                    return (
                      <article
                        key={imageKey}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#d8b86a]/70 sm:p-5"
                      >
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-4">
                            <div className="relative flex h-24 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-[#f5f7fa]">
                              {showImage ? (
                                <img
                                  src={fullImageUrl}
                                  alt={item.nom || 'Produit'}
                                  className="h-full w-full object-cover"
                                  onError={() =>
                                    setBrokenImages((prev) => ({
                                      ...prev,
                                      [imageKey]: true,
                                    }))
                                  }
                                />
                              ) : (
                                <span className="text-3xl">📦</span>
                              )}
                            </div>

                            <div className="min-w-0">
                              <h4 className="break-words font-extrabold text-[#10233f]">
                                {item.nom || item.name || 'Produit sans nom'}
                              </h4>
                              <p className="mt-1 text-xs text-slate-500">
                                Prix unitaire :{' '}
                                <span className="font-bold text-[#a4853e]">
                                  {formatPrix(unitPrice)}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:border-0 sm:pt-0">
                            <div className="flex items-center rounded-xl border border-slate-200 bg-[#f8fafc] p-1">
                              <button
                                type="button"
                                aria-label="Diminuer la quantité"
                                onClick={() =>
                                  modifierQuantite(itemId, Math.max(1, qty - 1))
                                }
                                className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-[#10233f] transition hover:bg-[#e8edf4]"
                              >
                                −
                              </button>
                              <span className="w-10 text-center text-sm font-black">
                                {qty}
                              </span>
                              <button
                                type="button"
                                aria-label="Augmenter la quantité"
                                onClick={() =>
                                  modifierQuantite(itemId, qty + 1)
                                }
                                className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-[#10233f] transition hover:bg-[#e8edf4]"
                              >
                                +
                              </button>
                            </div>

                            <div className="min-w-[110px] text-right">
                              <p className="text-sm font-black text-[#10233f]">
                                {formatPrix(lineTotal)}
                              </p>
                              <button
                                type="button"
                                onClick={() => retirerDuPanier(itemId)}
                                className="mt-2 text-xs font-semibold text-red-500 transition hover:text-red-700"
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
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#d8b86a]/40 bg-[#fffaf0] p-4 sm:p-5">
                    <span className="inline-block rounded-full bg-[#d8b86a]/25 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#8a6c2c]">
                      Réservation — Intervention / Service
                    </span>
                    <h3 className="mt-1.5 font-extrabold text-[#10233f]">
                      Services à planifier
                    </h3>
                  </div>

                  {servicesPanier.map(({ item, idx }) => {
                    const itemId = getItemIdentifier(item, idx);
                    const unitPrice = getItemUnitPrice(item);
                    return (
                      <article
                        key={`srv-${String(itemId)}-${idx}`}
                        className="flex items-center justify-between gap-4 rounded-2xl border border-[#d8b86a]/30 bg-white p-4 shadow-sm sm:p-5"
                      >
                        <div>
                          <h4 className="font-extrabold text-[#10233f]">
                            {item.nom || item.titre || 'Service Kanari'}
                          </h4>
                          <p className="mt-1 text-xs text-slate-500">
                            {unitPrice > 0
                              ? `Estimation : ${formatPrix(unitPrice)}`
                              : 'Devis / intervention sur place'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => retirerDuPanier(itemId)}
                          className="text-xs font-semibold text-red-500 transition hover:text-red-700"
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

            <aside className="space-y-5 lg:sticky lg:top-28">
              <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-[#102b4d] px-6 py-5 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#d8b86a]">
                    Validation
                  </p>
                  <h3 className="mt-1 text-lg font-black">Récapitulatif</h3>
                </div>

                <div className="space-y-5 p-6">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">
                      Sous-total ({totalUnites} article
                      {totalUnites > 1 ? 's' : ''})
                    </span>
                    <span className="font-bold text-[#10233f]">
                      {formatPrix(totalPanier)}
                    </span>
                  </div>

                  {hasProduits && (
                    <div className="border-t border-dashed border-slate-200 pt-5">
                      <h4 className="mb-3 text-sm font-extrabold text-[#10233f]">
                        Mode de livraison (Commande)
                      </h4>

                      <div className="space-y-2">
                        {MODES_LIVRAISON.map((m) => {
                          const active = modeLivraison === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setModeLivraison(m.id)}
                              className={`w-full rounded-xl border p-3 text-left transition ${
                                active
                                  ? 'border-[#102b4d] bg-[#102b4d]/5 ring-2 ring-[#d8b86a]/40'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-[#10233f]">
                                  {m.titre}
                                </span>
                                <span className="rounded-full bg-[#fffaf0] px-2 py-0.5 text-[10px] font-bold text-[#8a6c2c]">
                                  {m.badge}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-slate-500">
                                {m.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-4 space-y-3">
                        {modeLivraison !== 'retrait' && (
                          <label className="block">
                            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                              Adresse de livraison
                            </span>
                            <input
                              value={adresse}
                              onChange={(e) => setAdresse(e.target.value)}
                              placeholder="Quartier, rue, repère..."
                              className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm text-[#10233f] outline-none transition focus:border-[#c5a45b] focus:ring-2 focus:ring-[#d8b86a]/20"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  )}

                  {hasServices && (
                    <div className="border-t border-dashed border-slate-200 pt-5">
                      <h4 className="mb-3 text-sm font-extrabold text-[#10233f]">
                        Planification (Réservation)
                      </h4>

                      <div className="space-y-3">
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                            Date souhaitée
                          </span>
                          <input
                            type="date"
                            value={dateSouhaitee}
                            onChange={(e) => setDateSouhaitee(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-2.5 text-sm text-[#10233f] outline-none focus:border-[#c5a45b]"
                          />
                        </label>

                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                            Créneau
                          </span>
                          <select
                            value={creneauHoraire}
                            onChange={(e) => setCreneauHoraire(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-2.5 text-sm text-[#10233f] outline-none focus:border-[#c5a45b]"
                          >
                            <option value="matin">Matin (08h - 12h)</option>
                            <option value="apres_midi">Après-midi (14h - 18h)</option>
                            <option value="flexible">Flexible</option>
                          </select>
                        </label>

                        <label className="block">
                          <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                            Précision sur le besoin
                          </span>
                          <textarea
                            rows={2}
                            value={detailsBesoin}
                            onChange={(e) => setDetailsBesoin(e.target.value)}
                            placeholder="Lieu exact, urgence, accès..."
                            className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-2.5 text-sm text-[#10233f] outline-none focus:border-[#c5a45b]"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                      Numéro de téléphone
                    </span>
                    <input
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      placeholder="Votre numéro de téléphone"
                      inputMode="tel"
                      className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm text-[#10233f] outline-none transition focus:border-[#c5a45b] focus:ring-2 focus:ring-[#d8b86a]/20"
                    />
                  </label>

                  {erreur && (
                    <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-xs font-semibold leading-5 text-red-600">
                      {erreur}
                    </p>
                  )}

                  <div className="space-y-2 border-t border-slate-200 pt-5">
                    {hasProduits && (
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Frais de livraison</span>
                        <span className="font-bold text-[#8a6c2c]">
                          {fraisLivraisonLabel}
                        </span>
                      </div>
                    )}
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
                    className="w-full rounded-xl bg-gradient-to-r from-[#102b4d] to-[#173d66] px-5 py-4 text-sm font-black text-white shadow-lg shadow-[#102b4d]/20 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {envoi
                      ? 'Traitement en cours...'
                      : hasProduits
                        ? 'Continuer vers le paiement →'
                        : 'Finaliser la réservation →'}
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