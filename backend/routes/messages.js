const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { protect } = require('../middleware/auth');
const { Message, User, Reservation, Produit, Fournisseur } = require('../models');

const INCLUDE_EXPEDITEUR = {
    model: User,
    as: 'expediteur',
    attributes: ['id', 'nom', 'role']
};

async function verifierAccesReservation(reservationId, userId) {
    const resa = await Reservation.findByPk(reservationId, {
        include: [{ model: Fournisseur, as: 'prestataire', attributes: ['id', 'userId'] }]
    });
    if (!resa) return { ok: false, status: 404, message: 'Réservation introuvable.' };
    const estClient = resa.clientId === userId;
    const estPartenaire = resa.prestataire?.userId === userId;
    if (!estClient && !estPartenaire) {
        return { ok: false, status: 403, message: 'Accès refusé à cette discussion.' };
    }
    return { ok: true, resa };
}

// ── GET /api/messages/conversations-partenaire ──────────────────
router.get('/conversations-partenaire', protect, async (req, res) => {
    try {
        const profil = await Fournisseur.findOne({
            where: { userId: req.user.id },
            attributes: ['id', 'codeUnique']
        });
        if (!profil) {
            return res.status(403).json({ success: false, message: 'Profil partenaire introuvable.' });
        }

        const msgs = await Message.findAll({
            where: {
                fournisseurId: profil.id,
                produitId: { [Op.ne]: null },
                clientId: { [Op.ne]: null }
            },
            include: [
                { model: Produit, as: 'produitMessage', attributes: ['id', 'nom', 'prix', 'image'] },
                { model: User, as: 'clientMessage', attributes: ['id', 'nom', 'role'] }
            ],
            order: [['createdAt', 'DESC']],
            limit: 200
        });

        const fils = new Map();
        for (const m of msgs) {
            const cle = `${m.produitId}-${m.clientId}`;
            if (!fils.has(cle)) {
                fils.set(cle, {
                    produitId: m.produitId,
                    clientId: m.clientId,
                    produit: m.produitMessage || null,
                    client: m.clientMessage || null,
                    dernierMessage: m.contenu,
                    dernierEnvoi: m.createdAt,
                    nonLus: 0
                });
            }
            if (!m.lu && m.senderId !== req.user.id) {
                fils.get(cle).nonLus += 1;
            }
        }

        return res.json({ success: true, data: [...fils.values()] });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Erreur chargement conversations.' });
    }
});

// ── GET /api/messages/non-lus/:reservationId ───────────────────
router.get('/non-lus/:reservationId', protect, async (req, res) => {
    try {
        const check = await verifierAccesReservation(req.params.reservationId, req.user.id);
        if (!check.ok) return res.status(check.status).json({ success: false, message: check.message });

        const count = await Message.count({
            where: {
                reservationId: req.params.reservationId,
                lu: false,
                senderId: { [Op.ne]: req.user.id }
            }
        });
        return res.json({ success: true, count });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
});

// ── GET /api/messages/produit/:produitId ───────────────────────
router.get('/produit/:produitId', protect, async (req, res) => {
    try {
        const produitId = Number(req.params.produitId);
        const produit = await Produit.findByPk(produitId, {
            include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'userId'] }]
        });
        if (!produit) return res.status(404).json({ success: false, message: 'Produit introuvable.' });

        const estPartenaire = produit.fournisseur?.userId === req.user.id;
        const clientId = estPartenaire ? Number(req.query.clientId) : req.user.id;
        if (!clientId) {
            return res.status(400).json({ success: false, message: 'clientId requis pour le partenaire.' });
        }

        const where = {
            produitId,
            fournisseurId: produit.fournisseurId,
            clientId
        };

        const messages = await Message.findAll({
            where,
            include: [INCLUDE_EXPEDITEUR],
            order: [['createdAt', 'ASC']]
        });

        await Message.update(
            { lu: true },
            { where: { ...where, lu: false, senderId: { [Op.ne]: req.user.id } } }
        );

        return res.json({ success: true, data: messages });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
});

// ── GET /api/messages/:reservationId ──────────────────────────
router.get('/:reservationId', protect, async (req, res) => {
    try {
        const check = await verifierAccesReservation(req.params.reservationId, req.user.id);
        if (!check.ok) return res.status(check.status).json({ success: false, message: check.message });

        const messages = await Message.findAll({
            where: { reservationId: req.params.reservationId },
            include: [INCLUDE_EXPEDITEUR],
            order: [['createdAt', 'ASC']]
        });

        await Message.update(
            { lu: true },
            { where: { reservationId: req.params.reservationId, lu: false, senderId: { [Op.ne]: req.user.id } } }
        );

        return res.json({ success: true, data: messages });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
});

// ── POST /api/messages ─────────────────────────────────────────
router.post('/', protect, async (req, res) => {
    try {
        const { reservationId, produitId, clientId: clientIdBody, contenu } = req.body;
        if (!contenu?.trim()) {
            return res.status(400).json({ success: false, message: 'Message vide.' });
        }

        const payload = {
            reservationId: null,
            produitId: null,
            fournisseurId: null,
            clientId: null,
            senderId: req.user.id,
            contenu: contenu.trim()
        };

        if (reservationId) {
            const check = await verifierAccesReservation(reservationId, req.user.id);
            if (!check.ok) return res.status(check.status).json({ success: false, message: check.message });
            payload.reservationId = check.resa.id;
            payload.fournisseurId = check.resa.fournisseurId;
            payload.clientId = check.resa.clientId;
        } else if (produitId) {
            const produit = await Produit.findByPk(produitId, {
                include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'userId'] }]
            });
            if (!produit) return res.status(404).json({ success: false, message: 'Produit introuvable.' });
            if (!produit.fournisseurId) {
                return res.status(400).json({ success: false, message: 'Aucun partenaire associé à ce produit.' });
            }

            const estPartenaire = produit.fournisseur?.userId === req.user.id;
            const clientId = estPartenaire ? Number(clientIdBody) : req.user.id;
            if (!clientId) {
                return res.status(400).json({ success: false, message: 'clientId requis pour répondre.' });
            }
            if (!estPartenaire && clientId !== req.user.id) {
                return res.status(403).json({ success: false, message: 'Action non autorisée.' });
            }

            payload.produitId = produit.id;
            payload.fournisseurId = produit.fournisseurId;
            payload.clientId = clientId;
        } else {
            return res.status(400).json({ success: false, message: 'reservationId ou produitId requis.' });
        }

        const msg = await Message.create(payload);
        const complet = await Message.findByPk(msg.id, { include: [INCLUDE_EXPEDITEUR] });
        return res.status(201).json({ success: true, data: complet });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Erreur envoi.' });
    }
});

module.exports = router;