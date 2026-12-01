// backend/controllers/suiviController.js
const { Reservation, Fournisseur, MissionPosition } = require('../models');

// Le suivi n'existe que pendant ces statuts : jamais avant l'acceptation, jamais après la fin.
const STATUTS_SUIVI = ['ACCEPTEE', 'EN_COURS'];

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// Charge la mission et vérifie QUI demande : client de la mission, prestataire assigné, ou admin.
async function chargerEtAutoriser(req, res) {
    const reservation = await Reservation.findByPk(req.params.id);
    if (!reservation) {
        res.status(404).json({ success: false, message: 'Mission introuvable.' });
        return null;
    }
    const fournisseur = await Fournisseur.findOne({ where: { userId: req.user.id } });
    const estPrestataire = !!fournisseur && reservation.fournisseurId === fournisseur.id;
    const estClient = reservation.clientId === req.user.id ||
        (!!req.user.telephone && reservation.telephone === req.user.telephone);
    const estAdmin = ['admin', 'ADMIN'].includes(req.user.role); // adaptez au nom réel de votre champ rôle

    if (!estPrestataire && !estClient && !estAdmin) {
        res.status(403).json({ success: false, message: 'Accès refusé à cette mission.' });
        return null;
    }
    return { reservation, estPrestataire, estClient, estAdmin };
}

// ── PUT /api/missions/:id/position — envoyé par le PRESTATAIRE ──
exports.envoyerPosition = async (req, res) => {
    try {
        const ctx = await chargerEtAutoriser(req, res);
        if (!ctx) return;
        if (!ctx.estPrestataire) {
            return res.status(403).json({ success: false, message: 'Seul le prestataire assigné peut partager sa position.' });
        }
        if (!STATUTS_SUIVI.includes(ctx.reservation.statut)) {
            return res.status(409).json({ success: false, message: 'Le suivi n\'est pas actif pour cette mission.' });
        }

        const latitude = num(req.body.latitude);
        const longitude = num(req.body.longitude);
        if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
            return res.status(400).json({ success: false, message: 'Coordonnées invalides.' });
        }

        await MissionPosition.upsert({
            reservationId: ctx.reservation.id,
            latitude,
            longitude,
            precision: num(req.body.precision),
            vitesse: num(req.body.vitesse)
        });
        return res.json({ success: true });
    } catch (error) {
        console.error('Erreur envoyerPosition :', error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

// ── GET /api/missions/:id/suivi — lu par le CLIENT, le PRESTATAIRE ou l'admin ──
exports.lireSuivi = async (req, res) => {
    try {
        const ctx = await chargerEtAutoriser(req, res);
        if (!ctx) return;
        const { reservation } = ctx;
        const actif = STATUTS_SUIVI.includes(reservation.statut);

        const clientLat = num(reservation.latitudeClient);
        const clientLng = num(reservation.longitudeClient);

        let prestataire = null;
        if (actif) {
            const p = await MissionPosition.findByPk(reservation.id);
            if (p) {
                prestataire = {
                    latitude: Number(p.latitude),
                    longitude: Number(p.longitude),
                    precision: p.precision,
                    updatedAt: p.updatedAt
                };
            }
        }

        return res.json({
            success: true,
            data: {
                statut: reservation.statut,
                actif,
                client: clientLat !== null && clientLng !== null ? { latitude: clientLat, longitude: clientLng } : null,
                prestataire
            }
        });
    } catch (error) {
        console.error('Erreur lireSuivi :', error);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};