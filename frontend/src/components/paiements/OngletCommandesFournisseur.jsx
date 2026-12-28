// Onglet « Commandes » du prestataire : commandes PAYÉES à préparer, avec suivi de livraison
import React, { useEffect, useState, useCallback } from 'react';
import { getCommandesFournisseur, majLivraisonCommande, fcfa, ETAPES_LIVRAISON } from '../../util/paiementsApi';

const SUIVANT = {
    a_preparer: ['en_preparation', 'Commencer la préparation'],
    en_preparation: ['expediee', 'Marquer expédiée'],
    expediee: ['livree', 'Marquer livrée'],
};

function normaliserCommandes(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.commandes)) return payload.commandes;
    return [];
}

function formatDateSafe(valeur) {
    if (!valeur) return '—';
    const d = new Date(valeur);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR');
}

export default function OngletCommandesFournisseur() {
    const [commandes, setCommandes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [erreur, setErreur] = useState('');
    const [action, setAction] = useState(null);

    const charger = useCallback(async () => {
        try {
            const d = await getCommandesFournisseur();
            setCommandes(normaliserCommandes(d));
            setErreur('');
        } catch (e) {
            setErreur(e?.message || 'Impossible de charger les commandes.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        charger();
        const i = setInterval(() => {
            if (!document.hidden) charger();
        }, 15000);
        return () => clearInterval(i);
    }, [charger]);

    const avancer = async (id, statut) => {
        setAction(id);
        try {
            await majLivraisonCommande(id, statut);
            await charger();
        } catch (e) {
            alert(e?.message || 'Erreur lors de la mise à jour.');
        } finally {
            setAction(null);
        }
    };

    if (loading) return <p className="text-sm text-slate-500 animate-pulse">Chargement des commandes…</p>;

    const listeCommandes = Array.isArray(commandes) ? commandes : [];

    return (
        <div className="space-y-4 text-left">
            <h3 className="font-extrabold text-xl text-[#061a3a]">Commandes à préparer</h3>
            <p className="text-xs text-slate-500">Seules les commandes déjà payées apparaissent ici.</p>
            {erreur && <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-xs">{erreur}</div>}
            {!erreur && listeCommandes.length === 0 && (
                <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-slate-500 text-sm">
                    Aucune commande payée pour le moment.
                </div>
            )}

            {listeCommandes.map((c, idx) => {
                const commandeId = c?.commandeId ?? c?.id ?? idx;
                const articles = Array.isArray(c?.articles)
                    ? c.articles
                    : Array.isArray(c?.itemsCommande)
                        ? c.itemsCommande
                        : [];
                const suivant = SUIVANT[c?.statutLivraison];
                const etapeLabel = ETAPES_LIVRAISON.find((e) => e.id === c?.statutLivraison)?.label || c?.statutLivraison || 'En attente';

                return (
                    <div key={commandeId} className="bg-white border border-slate-200 rounded-3xl p-6 space-y-3">
                        <div className="flex flex-wrap justify-between gap-3">
                            <div>
                                <span className="text-xs font-bold text-indigo-500">Commande #{commandeId}</span>
                                <p className="text-[11px] text-slate-500">{formatDateSafe(c?.date || c?.createdAt)}</p>
                                {c?.client && (
                                    <p className="text-sm font-semibold text-[#061a3a] mt-1">
                                        {c.client.nom} {c.client.telephone && `· ${c.client.telephone}`}
                                    </p>
                                )}
                                {(c?.adresseLivraison || c?.telephoneLivraison) && (
                                    <p className="text-xs text-slate-600">
                                        Livrer à : {c.adresseLivraison || '—'}
                                        {c.telephoneLivraison && ` · ${c.telephoneLivraison}`}
                                    </p>
                                )}
                            </div>
                            <div className="text-right">
                                <p className="font-mono font-extrabold text-lg text-[#061a3a]">{fcfa(c?.total ?? c?.montantTotal ?? 0)}</p>
                                <span className="text-[11px] font-bold text-emerald-700">{etapeLabel}</span>
                            </div>
                        </div>

                        <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl">
                            {articles.length === 0 ? (
                                <p className="p-3 text-xs text-slate-500">Détail des articles indisponible.</p>
                            ) : (
                                articles.map((a, aIdx) => {
                                    const nom = a?.nom || a?.nomProduit || a?.produitCommandeProduit?.nom || 'Article';
                                    const quantite = Number(a?.quantite || 1);
                                    const sousTotal = a?.sousTotal ?? (Number(a?.prixUnitaire || 0) * quantite);
                                    return (
                                        <div key={a?.itemId ?? a?.id ?? `${commandeId}-${aIdx}`} className="flex justify-between p-3 text-sm">
                                            <span className="font-semibold text-[#061a3a]">
                                                {nom} <span className="text-slate-500 font-normal">×{quantite}</span>
                                            </span>
                                            <span className="font-mono text-xs font-bold">{fcfa(sousTotal)}</span>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {suivant && (
                            <button
                                onClick={() => avancer(commandeId, suivant[0])}
                                disabled={action === commandeId}
                                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black rounded-xl text-xs shadow-lg disabled:opacity-50"
                            >
                                {action === commandeId ? 'Mise à jour…' : suivant[1]}
                            </button>
                        )}
                    </div>
                );
            })}
        </div>
    );
}