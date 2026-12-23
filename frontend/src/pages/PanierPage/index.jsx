import React, { useState } from 'react';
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
  const raw =
    item?.quantite ??
    item?.qte ??
    item?.qty ??
    item?.quantity ??
    1;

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
  const [adresse, setAdresse] = useState('');
  const [telephone, setTelephone] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [brokenImages, setBrokenImages] = useState({});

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

  const totalUnites = panier.reduce((acc, item) => acc + getItemQty(item), 0);

  const handleProcederPaiement = async () => {
    if (!panier.length || envoi) return;

    if (!adresse.trim() || telephone.replace(/\D/g, '').length < 8) {
      setErreur(
        'Veuillez renseigner votre adresse et un numéro de téléphone valide.'
      );
      return;
    }

    setEnvoi(true);
    setErreur('');

    try {
      const r = await creerCommande({
        produits: panier.map((item, idx) => ({
          produitId:
            item.produitId ||
            item.id ||
            item._id ||
            getItemIdentifier(item, idx),
          quantite: getItemQty(item),
        })),
        fraisLivraison: 0,
        adresseLivraison: adresse.trim(),
        telephoneLivraison: telephone.trim(),
      });

      viderPanier();
      navigate('/paiement', {
        state: { commandeId: r.commandeId },
      });
    } catch (e) {
      setErreur(e.message || 'Impossible de créer la commande.');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f7fa] pb-16 font-sans text-[#10233f]">
      {/* EN-TÊTE */}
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
        {/* TITRE */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a4853e]">
              Votre sélection
            </p>
            <h2 className="text-2xl font-black text-[#10233f] sm:text-3xl">
              Votre panier Kanari
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Vérifiez vos articles avant de poursuivre votre commande.
            </p>
          </div>

          {panier.length > 0 && (
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#d8b86a]/40 bg-[#fffaf0] px-4 py-2 text-xs font-bold text-[#8a6c2c]">
              {panier.length} ligne{panier.length > 1 ? 's' : ''}
              <span className="text-slate-300">|</span>
              {totalUnites} article{totalUnites > 1 ? 's' : ''}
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
              Vous n'avez pas encore sélectionné de produit. Découvrez les
              articles et services disponibles sur Kanari.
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
            {/* ARTICLES */}
            <section className="space-y-4 lg:col-span-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h3 className="font-extrabold text-[#10233f]">
                  Articles sélectionnés
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Modifiez les quantités ou retirez un article de votre panier.
                </p>
              </div>

              {panier.map((item, idx) => {
                const itemId = getItemIdentifier(item, idx);
                const unitPrice = getItemUnitPrice(item);
                const qty = getItemQty(item);
                const lineTotal = unitPrice * qty;

                const rawImage =
                  item.image || item.photo || item.imageUrl || item.image_url;

                const fullImageUrl = getImageUrl(rawImage);
                const imageKey = `${String(itemId)}-${idx}`;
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
                          <h3 className="break-words font-extrabold text-[#10233f]">
                            {item.nom || item.name || 'Produit sans nom'}
                          </h3>
                          <p className="mt-2 text-xs text-slate-500">
                            Prix unitaire
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-[#a4853e]">
                            {formatPrix(unitPrice)}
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
                            onClick={() => modifierQuantite(itemId, qty + 1)}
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

            {/* RÉCAPITULATIF */}
            <aside className="space-y-5 lg:sticky lg:top-28">
              <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-[#102b4d] px-6 py-5 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#d8b86a]">
                    Commande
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

                  <div className="border-t border-dashed border-slate-200 pt-5">
                    <h4 className="mb-3 text-sm font-extrabold text-[#10233f]">
                      Informations de livraison
                    </h4>

                    <div className="space-y-3">
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Adresse de livraison
                        </span>
                        <input
                          value={adresse}
                          onChange={(e) => setAdresse(e.target.value)}
                          placeholder="Quartier, rue, repère..."
                          className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm text-[#10233f] outline-none transition placeholder:text-slate-400 focus:border-[#c5a45b] focus:ring-2 focus:ring-[#d8b86a]/20"
                        />
                      </label>

                      <label className="block">
                        <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                          Numéro de téléphone
                        </span>
                        <input
                          value={telephone}
                          onChange={(e) => setTelephone(e.target.value)}
                          placeholder="Votre numéro de téléphone"
                          inputMode="tel"
                          className="w-full rounded-xl border border-slate-200 bg-[#f8fafc] px-4 py-3 text-sm text-[#10233f] outline-none transition placeholder:text-slate-400 focus:border-[#c5a45b] focus:ring-2 focus:ring-[#d8b86a]/20"
                        />
                      </label>
                    </div>
                  </div>

                  {erreur && (
                    <p className="rounded-xl border border-red-100 bg-red-50 p-3 text-xs font-semibold leading-5 text-red-600">
                      {erreur}
                    </p>
                  )}

                  <div className="border-t border-slate-200 pt-5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#10233f]">Total</span>
                      <span className="text-xl font-black text-[#a4853e]">
                        {formatPrix(totalPanier)}
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] leading-5 text-slate-400">
                      Les éventuels frais supplémentaires seront confirmés
                      selon les modalités de votre commande.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleProcederPaiement}
                    disabled={envoi}
                    className="w-full rounded-xl bg-gradient-to-r from-[#102b4d] to-[#173d66] px-5 py-4 text-sm font-black text-white shadow-lg shadow-[#102b4d]/20 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {envoi
                      ? 'Création de la commande...'
                      : 'Continuer vers le paiement →'}
                  </button>

                  <div className="flex items-center justify-center gap-2 text-center text-[11px] text-slate-400">
                    <span className="text-[#a4853e]">◆</span>
                    Votre commande est prise en charge par Kanari Service.
                  </div>
                </div>
              </section>

              <div className="rounded-2xl border border-[#d8b86a]/30 bg-[#fffaf0] p-4">
                <p className="text-xs font-bold text-[#8a6c2c]">
                  Besoin d'assistance ?
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  L'équipe Kanari vous accompagne dans le suivi de votre
                  commande.
                </p>
              </div>
            </aside>
          </div>
        )}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white px-4 py-6 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a4853e]">
          KANARI SERVICE
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          Des solutions rapides, fiables et professionnelles.
        </p>
      </footer>
    </div>
  );
}