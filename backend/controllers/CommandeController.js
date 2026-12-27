const crypto = require('crypto');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { Commande, CommandeProduit, Produit, Fournisseur, Paiement } = require('../models');
const { sendNotification } = require('../utils/notifications');

const TAUX_BOUTIQUE_DEFAUT = Number(process.env.COMMISSION_BOUTIQUE ?? 5);

function genererCode6Chiffres() {
    return String(crypto.randomInt(100000, 1000000));
}

function normaliserLivraison(modeLivraison, fraisLivraison) {
    if (modeLivraison === 'kanari') {
        const montant = Number(fraisLivraison);
        if (Number.isFinite(montant) && montant > 0) {
            return {
                modeLivraison: 'kanari',
                fraisLivraison: Math.round(montant),
                statutFraisLivraison: 'defini',
            };
        }
        return {
            modeLivraison: 'kanari',
            fraisLivraison: 0,
            statutFraisLivraison: 'a_definir',
        };
    }

    return {
        modeLivraison: modeLivraison === 'livreur_client' ? 'livreur_client' : 'retrait',
        fraisLivraison: 0,
        statutFraisLivraison: 'aucun',
    };
}

function extraireTauxCommission(fournisseur, fallback = TAUX_BOUTIQUE_DEFAUT) {
    const raw = fournisseur?.tauxCommission ?? fournisseur?.commissionPct ?? null;
    if (raw === null || raw === undefined || raw === '') return fallback;
    const taux = Number(raw);
    if (!Number.isFinite(taux) || taux < 0) return fallback;
    return Math.min(100, taux);
}

function calculerSnapshotDepuisSousTotaux(sousTotauxParFournisseur, tauxFallback = TAUX_BOUTIQUE_DEFAUT) {
    let sousTotalProduits = 0;
    let montantCommissionSnapshot = 0;

    for (const entry of sousTotauxParFournisseur) {
        const sub = Math.max(0, Math.round(Number(entry.sousTotal || 0)));
        const taux = extraireTauxCommission(entry.fournisseur, tauxFallback);
        sousTotalProduits += sub;
        montantCommissionSnapshot += Math.round((sub * taux) / 100);
    }

    if (sousTotalProduits <= 0) {
        return { tauxCommissionSnapshot: tauxFallback, montantCommissionSnapshot: 0 };
    }

    const tauxEffectif =
        sousTotauxParFournisseur.length === 1
            ? extraireTauxCommission(sousTotauxParFournisseur[0].fournisseur, tauxFallback)
            : Number(((montantCommissionSnapshot / sousTotalProduits) * 100).toFixed(2));

    return { tauxCommissionSnapshot: tauxEffectif, montantCommissionSnapshot };
}

async function recalculerTotalCommande(commandeId, t) {
    const commande = await Commande.findByPk(commandeId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!commande) return null;

    const items = await CommandeProduit.findAll({
        where: { commandeId },
        include: [
            {
                model: Produit,
                as: 'produitCommandeProduit',
                attributes: ['id', 'prix', 'fournisseurId'],
                required: false,
                include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'tauxCommission'], required: false }],
            },
        ],
        transaction: t,
    });

    const parFourn = new Map();
    let sousTotalProduits = 0;

    for (const item of items) {
        const prix = Number(item.prixUnitaire ?? item.produitCommandeProduit?.prix ?? 0);
        const sub = Math.round(prix * Number(item.quantite || 0));
        sousTotalProduits += sub;

        const fid = item.fournisseurId ?? item.produitCommandeProduit?.fournisseurId ?? null;
        if (fid) {
            const courant = parFourn.get(fid) || {
                sousTotal: 0,
                fournisseur: item.produitCommandeProduit?.fournisseur || null,
            };
            courant.sousTotal += sub;
            if (!courant.fournisseur) {
                courant.fournisseur = await Fournisseur.findByPk(fid, {
                    attributes: ['id', 'tauxCommission'],
                    transaction: t,
                });
            }
            parFourn.set(fid, courant);
        }
    }

    const frais = Math.round(Number(commande.fraisLivraison || 0));
    const montantTotal = sousTotalProduits + frais;

    const paiementActif = await Paiement.findOne({
        where: { commandeId, statut: { [Op.in]: ['en_attente', 'valide'] } },
        transaction: t,
    });

    let tauxCommissionSnapshot = commande.tauxCommissionSnapshot;
    let montantCommissionSnapshot = commande.montantCommissionSnapshot;

    if (!paiementActif) {
        if (parFourn.size > 0) {
            const snap = calculerSnapshotDepuisSousTotaux([...parFourn.values()]);
            tauxCommissionSnapshot = snap.tauxCommissionSnapshot;
            montantCommissionSnapshot = snap.montantCommissionSnapshot;
        } else {
            const taux =
                tauxCommissionSnapshot !== null && tauxCommissionSnapshot !== undefined
                    ? Number(tauxCommissionSnapshot)
                    : TAUX_BOUTIQUE_DEFAUT;
            tauxCommissionSnapshot = taux;
            montantCommissionSnapshot = Math.round((sousTotalProduits * taux) / 100);
        }
    }

    await commande.update({ montantTotal, tauxCommissionSnapshot, montantCommissionSnapshot }, { transaction: t });
    return commande;
}

exports.create = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const userId = req.user?.id;
        if (!userId) {
            await t.rollback();
            return res.status(401).json({ success: false, message: 'Non authentifié.' });
        }

        const {
            produits,
            fraisLivraison,
            modeLivraison,
            adresseLivraison,
            telephoneContact,
            telephoneLivraison,
        } = req.body;

        if (!Array.isArray(produits) || produits.length === 0) {
            await t.rollback();
            return res.status(400).json({ success: false, message: 'Le panier est vide.' });
        }

        let sousTotalGlobal = 0;
        const itemsValides = [];
        const fournisseursMap = {};
        const fournisseursObjets = new Map();
        const sousTotauxParFourn = new Map();

        for (const item of produits) {
            const quantite = Number(item.quantite);
            const produitId = Number(item.produitId);
            if (!Number.isInteger(produitId) || produitId <= 0 || !Number.isFinite(quantite) || quantite <= 0) {
                await t.rollback();
                return res.status(400).json({ success: false, message: 'Produit ou quantité invalide.' });
            }

            const produit = await Produit.findByPk(produitId, {
                include: [{ model: Fournisseur, as: 'fournisseur', required: false }],
                transaction: t,
            });
            if (!produit) {
                await t.rollback();
                return res.status(404).json({ success: false, message: `Produit #${produitId} introuvable.` });
            }

            const prixUnitaire = Math.round(Number(produit.prix || 0));
            const sousTotal = prixUnitaire * quantite;
            sousTotalGlobal += sousTotal;

            itemsValides.push({
                produit,
                produitId: produit.id,
                fournisseurId: produit.fournisseurId ?? null,
                quantite,
                prixUnitaire,
            });

            if (produit.fournisseurId) {
                if (!fournisseursMap[produit.fournisseurId]) fournisseursMap[produit.fournisseurId] = [];
                fournisseursMap[produit.fournisseurId].push({ produit, quantite, sousTotal });
                if (produit.fournisseur) fournisseursObjets.set(produit.fournisseurId, produit.fournisseur);
                const prev = sousTotauxParFourn.get(produit.fournisseurId) || {
                    sousTotal: 0,
                    fournisseur: produit.fournisseur || null,
                };
                prev.sousTotal += sousTotal;
                sousTotauxParFourn.set(produit.fournisseurId, prev);
            }
        }

        const livraison = normaliserLivraison(modeLivraison, fraisLivraison);
        const montantTotal = sousTotalGlobal + livraison.fraisLivraison;
        const codeConfirmation = genererCode6Chiffres();

        const fournisseurIds = Object.keys(fournisseursMap);
        const fournisseurPrincipalId = fournisseurIds.length === 1 ? Number(fournisseurIds[0]) : null;

        let tauxCommissionSnapshot = TAUX_BOUTIQUE_DEFAUT;
        let montantCommissionSnapshot = Math.round((sousTotalGlobal * TAUX_BOUTIQUE_DEFAUT) / 100);

        if (sousTotauxParFourn.size > 0) {
            const snap = calculerSnapshotDepuisSousTotaux([...sousTotauxParFourn.values()]);
            tauxCommissionSnapshot = snap.tauxCommissionSnapshot;
            montantCommissionSnapshot = snap.montantCommissionSnapshot;
        }

        const telFinal = telephoneContact ?? telephoneLivraison ?? null;

        const commande = await Commande.create(
            {
                clientId: userId,
                fournisseurId: fournisseurPrincipalId,
                modeLivraison: livraison.modeLivraison,
                statutFraisLivraison: livraison.statutFraisLivraison,
                fraisLivraison: livraison.fraisLivraison,
                adresseLivraison: adresseLivraison ? String(adresseLivraison).trim() : null,
                telephoneContact: telFinal ? String(telFinal).trim() : null,
                codeConfirmation,
                tauxCommissionSnapshot,
                montantCommissionSnapshot,
                montantTotal,
                statut: 'en_attente',
                statutPaiement: 'en_attente',
            },
            { transaction: t }
        );

        for (const entry of itemsValides) {
            await CommandeProduit.create(
                {
                    commandeId: commande.id,
                    produitId: entry.produitId,
                    fournisseurId: entry.fournisseurId,
                    quantite: entry.quantite,
                    prixUnitaire: entry.prixUnitaire,
                    nomProduit: entry.produit.nom,
                },
                { transaction: t }
            );
        }

        await t.commit();

        for (const [fournisseurId, articles] of Object.entries(fournisseursMap)) {
            try {
                const fournisseur =
                    fournisseursObjets.get(Number(fournisseurId)) || (await Fournisseur.findByPk(fournisseurId));
                if (fournisseur?.fcmToken) {
                    const resumeArticles = articles.map((a) => `- ${a.produit.nom} (x${a.quantite})`).join('\n');
                    await sendNotification({
                        token: fournisseur.fcmToken,
                        title: 'Nouvelle Commande Reçue',
                        body: `Commande #${commande.id} (${livraison.modeLivraison})\n${resumeArticles}`,
                        data: { type: 'COMMANDE', commandeId: String(commande.id) },
                    });
                }
            } catch (notifErr) {
                console.error(`Erreur notification fournisseur #${fournisseurId} :`, notifErr.message);
            }
        }

        return res.status(201).json({
            success: true,
            commandeId: commande.id,
            montant_total: montantTotal,
            modeLivraison: livraison.modeLivraison,
            statutFraisLivraison: livraison.statutFraisLivraison,
            statutPaiement: 'en_attente',
            tauxCommissionSnapshot,
            montantCommissionSnapshot,
            message: 'Commande créée. Veuillez procéder au paiement.',
        });
    } catch (error) {
        if (!t.finished) await t.rollback();
        console.error('Erreur create commande:', error?.parent?.sqlMessage || error);
        return res.status(500).json({ success: false, message: 'Erreur serveur lors de la création de commande.' });
    }
};

exports.definirFraisLivraison = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const id = parseInt(req.params.id, 10);
        if (Number.isNaN(id)) {
            await t.rollback();
            return res.status(400).json({ success: false, message: 'ID commande invalide.' });
        }

        const frais = Number(req.body.fraisLivraison);
        if (!Number.isFinite(frais) || frais < 0) {
            await t.rollback();
            return res.status(400).json({ success: false, message: 'Frais de livraison invalides.' });
        }

        const commande = await Commande.findByPk(id, {
            include: [{ model: CommandeProduit, as: 'itemsCommande', required: false }],
            transaction: t,
            lock: t.LOCK.UPDATE,
        });
        if (!commande) {
            await t.rollback();
            return res.status(404).json({ success: false, message: 'Commande introuvable.' });
        }

        if (req.user?.role !== 'admin') {
            const profil = await Fournisseur.findOne({ where: { userId: req.user?.id }, attributes: ['id'] });
            const concerne =
                !!profil &&
                (commande.fournisseurId === profil.id ||
                    (commande.itemsCommande || []).some((i) => i.fournisseurId === profil.id));
            if (!concerne) {
                await t.rollback();
                return res.status(403).json({ success: false, message: 'Accès refusé.' });
            }
        }

        await commande.update(
            { modeLivraison: 'kanari', fraisLivraison: Math.round(frais), statutFraisLivraison: 'defini' },
            { transaction: t }
        );

        const commandeMaj = await recalculerTotalCommande(commande.id, t);
        await t.commit();
        return res.json({ success: true, data: commandeMaj });
    } catch (error) {
        if (!t.finished) await t.rollback();
        console.error('Erreur definirFraisLivraison:', error?.parent?.sqlMessage || error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

exports.confirmerLivraison = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (Number.isNaN(id)) {
            return res.status(400).json({ success: false, message: 'ID commande invalide.' });
        }

        const codeSaisi = String(req.body.codeConfirmation || '').trim();
        if (!/^\d{6}$/.test(codeSaisi)) {
            return res.status(400).json({ success: false, message: 'Code de confirmation à 6 chiffres requis.' });
        }

        const commande = await Commande.findByPk(id, {
            include: [{ model: CommandeProduit, as: 'itemsCommande', required: false }],
        });
        if (!commande) {
            return res.status(404).json({ success: false, message: 'Commande introuvable.' });
        }

        if (!['valide', 'paye', 'payé'].includes(String(commande.statutPaiement || '').toLowerCase())) {
            return res.status(400).json({ success: false, message: 'Le paiement doit être validé avant la remise.' });
        }

        if (req.user?.role !== 'admin' && commande.clientId !== req.user?.id) {
            const profil = await Fournisseur.findOne({ where: { userId: req.user?.id }, attributes: ['id'] });
            const concerne =
                !!profil &&
                (commande.fournisseurId === profil.id ||
                    (commande.itemsCommande || []).some((i) => i.fournisseurId === profil.id));
            if (!concerne) return res.status(403).json({ success: false, message: 'Accès refusé.' });
        }

        if (!commande.codeConfirmation || commande.codeConfirmation !== codeSaisi) {
            return res.status(400).json({ success: false, message: 'Code de confirmation incorrect.' });
        }

        await commande.update({ statut: 'livrée', confirmeLe: new Date() });
        return res.json({ success: true, message: 'Livraison confirmée avec succès.', data: commande });
    } catch (error) {
        console.error('Erreur confirmerLivraison:', error?.parent?.sqlMessage || error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

exports.getAll = async (req, res) => {
    try {
        if (!req.user?.id) return res.status(401).json({ success: false, message: 'Non authentifié.' });
        if (req.user.role === 'fournisseur') return exports.getByFournisseur(req, res);

        const where = req.user.role === 'admin' ? {} : { clientId: req.user.id };
        const commandes = await Commande.findAll({
            where,
            attributes: { exclude: ['codeConfirmation'] },
            include: [
                {
                    model: CommandeProduit,
                    as: 'itemsCommande',
                    required: false,
                    include: [
                        {
                            model: Produit,
                            as: 'produitCommandeProduit',
                            required: false,
                            include: [
                                {
                                    model: Fournisseur,
                                    as: 'fournisseur',
                                    required: false,
                                    attributes: ['id', 'nomEntreprise', 'telephone', 'tauxCommission'],
                                },
                            ],
                        },
                    ],
                },
            ],
            order: [['createdAt', 'DESC']],
        });
        return res.json({ success: true, data: commandes });
    } catch (error) {
        console.error('Erreur getAll commandes:', error?.parent?.sqlMessage || error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

exports.getByFournisseur = async (req, res) => {
    try {
        const fournisseur = await Fournisseur.findOne({ where: { userId: req.user?.id } });
        if (!fournisseur) return res.status(404).json({ success: false, message: 'Profil fournisseur introuvable.' });

        const commandes = await Commande.findAll({
            attributes: { exclude: ['codeConfirmation'] },
            include: [
                {
                    model: CommandeProduit,
                    as: 'itemsCommande',
                    required: true,
                    include: [
                        {
                            model: Produit,
                            as: 'produitCommandeProduit',
                            required: true,
                            where: { fournisseurId: fournisseur.id },
                            include: [
                                {
                                    model: Fournisseur,
                                    as: 'fournisseur',
                                    required: false,
                                    attributes: ['id', 'nomEntreprise', 'telephone', 'tauxCommission'],
                                },
                            ],
                        },
                    ],
                },
            ],
            order: [['createdAt', 'DESC']],
            distinct: true,
        });

        const data = commandes.map((c) => ({
            ...c.toJSON(),
            referenceCompteRecepteur: `CPT-FRN-${fournisseur.id}`,
        }));

        return res.json({ success: true, data });
    } catch (error) {
        console.error('Erreur getByFournisseur :', error?.parent?.sqlMessage || error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

exports.getById = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (Number.isNaN(id)) return res.status(400).json({ success: false, message: 'ID commande invalide.' });

        const commande = await Commande.findByPk(id, {
            include: [
                {
                    model: CommandeProduit,
                    as: 'itemsCommande',
                    required: false,
                    include: [
                        {
                            model: Produit,
                            as: 'produitCommandeProduit',
                            required: false,
                            include: [
                                {
                                    model: Fournisseur,
                                    as: 'fournisseur',
                                    required: false,
                                    attributes: ['id', 'nomEntreprise', 'telephone', 'tauxCommission'],
                                },
                            ],
                        },
                    ],
                },
            ],
        });
        if (!commande) return res.status(404).json({ success: false, message: 'Commande non trouvée' });

        if (req.user?.role !== 'admin' && commande.clientId !== req.user?.id) {
            const profil = await Fournisseur.findOne({ where: { userId: req.user?.id }, attributes: ['id'] });
            const concerneFournisseur =
                !!profil &&
                (commande.itemsCommande || []).some(
                    (item) => (item.fournisseurId ?? item.produitCommandeProduit?.fournisseurId) === profil.id
                );
            if (!concerneFournisseur) return res.status(403).json({ success: false, message: 'Accès refusé.' });
        }

        const json = commande.toJSON();
        const estPayee = ['valide', 'paye', 'payé'].includes(String(json.statutPaiement || '').toLowerCase());
        if (!estPayee && req.user?.role !== 'admin') {
            delete json.codeConfirmation;
        }

        return res.json({ success: true, data: json });
    } catch (error) {
        console.error('Erreur getById commande:', error?.parent?.sqlMessage || error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

exports.ajouterProduitALaCommande = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const commandeId = Number(req.body?.commandeId);
        const produitId = Number(req.body?.produitId);
        const qte = Number(req.body?.quantite);

        if (
            !Number.isInteger(commandeId) ||
            commandeId <= 0 ||
            !Number.isInteger(produitId) ||
            produitId <= 0 ||
            !Number.isFinite(qte) ||
            qte <= 0
        ) {
            await t.rollback();
            return res.status(400).json({ success: false, message: 'Paramètres invalides.' });
        }

        const commande = await Commande.findByPk(commandeId, { transaction: t, lock: t.LOCK.UPDATE });
        if (!commande) {
            await t.rollback();
            return res.status(404).json({ success: false, message: 'Commande introuvable.' });
        }
        if (req.user?.role !== 'admin' && commande.clientId !== req.user?.id) {
            await t.rollback();
            return res.status(403).json({ success: false, message: 'Cette commande ne vous appartient pas.' });
        }

        const paiementBloquant = await Paiement.findOne({
            where: { commandeId, statut: { [Op.in]: ['en_attente', 'valide'] } },
            transaction: t,
        });
        if (paiementBloquant) {
            await t.rollback();
            return res.status(409).json({
                success: false,
                message: 'Impossible de modifier une commande déjà payée ou en attente.',
            });
        }

        const produit = await Produit.findByPk(produitId, { transaction: t });
        if (!produit) {
            await t.rollback();
            return res.status(404).json({ success: false, message: 'Produit introuvable.' });
        }

        const existant = await CommandeProduit.findOne({
            where: { commandeId, produitId },
            transaction: t,
            lock: t.LOCK.UPDATE,
        });

        let item;
        if (existant) {
            item = await existant.update(
                { quantite: Number(existant.quantite || 0) + qte },
                { transaction: t }
            );
        } else {
            item = await CommandeProduit.create(
                {
                    commandeId,
                    produitId,
                    fournisseurId: produit.fournisseurId ?? null,
                    quantite: qte,
                    prixUnitaire: Math.round(Number(produit.prix || 0)),
                    nomProduit: produit.nom,
                },
                { transaction: t }
            );
        }

        const commandeMaj = await recalculerTotalCommande(commandeId, t);
        await t.commit();

        return res.status(201).json({ success: true, data: item, montantTotal: commandeMaj?.montantTotal });
    } catch (error) {
        if (!t.finished) await t.rollback();
        console.error('Erreur ajouterProduitALaCommande:', error?.parent?.sqlMessage || error);
        if (error?.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ success: false, message: 'Produit déjà présent sur cette commande.' });
        }
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};