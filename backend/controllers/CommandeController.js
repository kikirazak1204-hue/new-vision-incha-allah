const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { Commande, CommandeProduit, Produit, Fournisseur, Paiement } = require('../models');
const { sendNotification } = require('../utils/notifications');

async function recalculerTotalCommande(commandeId, t) {
    const commande = await Commande.findByPk(commandeId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!commande) return null;

    const items = await CommandeProduit.findAll({
        where: { commandeId },
        include: [{ model: Produit, as: 'produitCommandeProduit', attributes: ['id', 'prix'], required: false }],
        transaction: t
    });

    const sousTotalProduits = items.reduce((sum, item) => {
        const prix = Number(item.prixUnitaire ?? item.produitCommandeProduit?.prix ?? 0);
        return sum + Math.round(prix * Number(item.quantite || 0));
    }, 0);

    const frais = Math.round(Number(commande.fraisLivraison || 0));
    const montantTotal = sousTotalProduits + frais;
    await commande.update({ montantTotal }, { transaction: t });
    return commande;
}

// Créer une commande complète (Panier) avec notification des fournisseurs
exports.create = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { produits, fraisLivraison } = req.body;

        if (!Array.isArray(produits) || produits.length === 0) {
            await t.rollback();
            return res.status(400).json({ success: false, message: 'Le panier est vide.' });
        }

        let sousTotalGlobal = 0;
        const itemsValides = [];
        const fournisseursMap = {};

        for (const item of produits) {
            const quantite = Number(item.quantite);
            if (!item.produitId || !Number.isFinite(quantite) || quantite <= 0) {
                await t.rollback();
                return res.status(400).json({ success: false, message: 'Produit ou quantité invalide.' });
            }

            const produit = await Produit.findByPk(item.produitId, {
                include: [{ model: Fournisseur, as: 'fournisseur' }],
                transaction: t
            });
            if (!produit) {
                await t.rollback();
                return res.status(404).json({ success: false, message: `Produit #${item.produitId} introuvable.` });
            }

            const prixUnitaire = Math.round(Number(produit.prix || 0));
            const sousTotal = prixUnitaire * quantite;
            sousTotalGlobal += sousTotal;

            itemsValides.push({
                produit,
                produitId: produit.id,
                fournisseurId: produit.fournisseurId,
                quantite,
                prixUnitaire,
                sousTotal
            });

            if (produit.fournisseurId) {
                if (!fournisseursMap[produit.fournisseurId]) fournisseursMap[produit.fournisseurId] = [];
                fournisseursMap[produit.fournisseurId].push({ produit, quantite, sousTotal });
            }
        }

        const frais = Math.max(0, Math.round(Number(fraisLivraison || 0)));
        const montantTotal = sousTotalGlobal + frais;

        const commande = await Commande.create({
            clientId: req.user.id,
            fraisLivraison: frais,
            montantTotal,
            statut: 'en_attente',
            statutPaiement: 'en_attente'
        }, { transaction: t });

        for (const entry of itemsValides) {
            await CommandeProduit.create({
                commandeId: commande.id,
                produitId: entry.produitId,
                fournisseurId: entry.fournisseurId,
                quantite: entry.quantite,
                prixUnitaire: entry.prixUnitaire,
                nomProduit: entry.produit.nom
            }, { transaction: t });
        }

        await t.commit();

        // Notifications hors transaction
        for (const [fournisseurId, articles] of Object.entries(fournisseursMap)) {
            try {
                const fournisseur = await Fournisseur.findByPk(fournisseurId);
                if (fournisseur?.fcmToken) {
                    const resumeArticles = articles.map((a) => `- ${a.produit.nom} (x${a.quantite})`).join('\n');
                    await sendNotification({
                        token: fournisseur.fcmToken,
                        title: 'Nouvelle Commande Reçue',
                        body: `Commande #${commande.id}\n${resumeArticles}`,
                        data: { type: 'COMMANDE', commandeId: String(commande.id) }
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
            message: 'Commande validée et transmise aux fournisseurs avec succès.'
        });
    } catch (error) {
        if (!t.finished) await t.rollback();
        console.error('Erreur create commande:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Récupérer les commandes (filtrées par rôle)
exports.getAll = async (req, res) => {
    try {
        if (req.user.role === 'fournisseur') {
            return exports.getByFournisseur(req, res);
        }

        const where = req.user.role === 'admin' ? {} : { clientId: req.user.id };
        const commandes = await Commande.findAll({
            where,
            include: [{
                model: CommandeProduit,
                as: 'itemsCommande',
                include: [{
                    model: Produit,
                    as: 'produitCommandeProduit',
                    include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'nomEntreprise', 'telephone'] }]
                }]
            }],
            order: [['createdAt', 'DESC']]
        });
        return res.json({ success: true, data: commandes });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Récupérer les commandes contenant les produits du fournisseur connecté
exports.getByFournisseur = async (req, res) => {
    try {
        const fournisseur = await Fournisseur.findOne({ where: { userId: req.user.id } });
        if (!fournisseur) {
            return res.status(404).json({ success: false, message: 'Profil fournisseur introuvable.' });
        }

        const commandes = await Commande.findAll({
            include: [{
                model: CommandeProduit,
                as: 'itemsCommande',
                required: true,
                include: [{
                    model: Produit,
                    as: 'produitCommandeProduit',
                    required: true,
                    where: { fournisseurId: fournisseur.id },
                    include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'nomEntreprise', 'telephone'] }]
                }]
            }],
            order: [['createdAt', 'DESC']],
            distinct: true
        });

        const data = commandes.map((c) => ({
            ...c.toJSON(),
            referenceCompteRecepteur: `CPT-FRN-${fournisseur.id}`
        }));

        return res.json({ success: true, data });
    } catch (error) {
        console.error('Erreur getByFournisseur :', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Récupérer une commande par ID (avec contrôle d'accès)
exports.getById = async (req, res) => {
    try {
        const commande = await Commande.findByPk(req.params.id, {
            include: [{
                model: CommandeProduit,
                as: 'itemsCommande',
                include: [{
                    model: Produit,
                    as: 'produitCommandeProduit',
                    include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'nomEntreprise', 'telephone'] }]
                }]
            }]
        });
        if (!commande) return res.status(404).json({ success: false, message: 'Commande non trouvée' });

        if (req.user.role !== 'admin' && commande.clientId !== req.user.id) {
            const profil = await Fournisseur.findOne({ where: { userId: req.user.id }, attributes: ['id'] });
            const concerneFournisseur = !!profil && (commande.itemsCommande || []).some(
                (item) => (item.fournisseurId ?? item.produitCommandeProduit?.fournisseurId) === profil.id
            );
            if (!concerneFournisseur) {
                return res.status(403).json({ success: false, message: 'Accès refusé.' });
            }
        }

        return res.json({ success: true, data: commande });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Ajouter un produit à une commande existante (propriétaire + non payée + recalcul total)
exports.ajouterProduitALaCommande = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { commandeId, produitId, quantite } = req.body;
        const qte = Number(quantite);
        if (!commandeId || !produitId || !Number.isFinite(qte) || qte <= 0) {
            await t.rollback();
            return res.status(400).json({ success: false, message: 'Paramètres invalides.' });
        }

        const commande = await Commande.findByPk(commandeId, { transaction: t, lock: t.LOCK.UPDATE });
        if (!commande) {
            await t.rollback();
            return res.status(404).json({ success: false, message: 'Commande introuvable.' });
        }
        if (req.user.role !== 'admin' && commande.clientId !== req.user.id) {
            await t.rollback();
            return res.status(403).json({ success: false, message: 'Cette commande ne vous appartient pas.' });
        }

        const paiementBloquant = await Paiement.findOne({
            where: { commandeId, statut: { [Op.in]: ['en_attente', 'valide'] } },
            transaction: t
        });
        if (paiementBloquant) {
            await t.rollback();
            return res.status(409).json({ success: false, message: 'Impossible de modifier une commande déjà payée ou en attente.' });
        }

        const produit = await Produit.findByPk(produitId, { transaction: t });
        if (!produit) {
            await t.rollback();
            return res.status(404).json({ success: false, message: 'Produit introuvable.' });
        }

        const item = await CommandeProduit.create({
            commandeId,
            produitId,
            fournisseurId: produit.fournisseurId,
            quantite: qte,
            prixUnitaire: Math.round(Number(produit.prix || 0)),
            nomProduit: produit.nom
        }, { transaction: t });

        const commandeMaj = await recalculerTotalCommande(commandeId, t);
        await t.commit();

        return res.status(201).json({
            success: true,
            data: item,
            montantTotal: commandeMaj?.montantTotal
        });
    } catch (error) {
        if (!t.finished) await t.rollback();
        return res.status(500).json({ success: false, message: error.message });
    }
};