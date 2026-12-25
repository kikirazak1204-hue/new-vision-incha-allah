const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');
const { protect } = require('../middleware/auth');
const { Message, User, Reservation, Produit, Fournisseur } = require('../models');

const INCLUDE_EXPEDITEUR = {
  model: User,
  as: 'expediteur',
  attributes: ['id', 'nom', 'role']
};

// Dossier d'upload local pour les vocaux (à servir via app.use('/uploads', express.static(...)))
const uploadDir = path.join(__dirname, '..', 'uploads', 'vocaux');
fs.mkdirSync(uploadDir, { recursive: true });

const uploadAudio = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.webm') || '.webm';
      cb(null, `vocal-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    }
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('audio/')) {
      return cb(null, true);
    }
    return cb(new Error('Format audio non supporté.'));
  }
});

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

async function resoudreCibleMessage({ reservationId, produitId, clientIdBody, userId }) {
  if (reservationId) {
    const check = await verifierAccesReservation(reservationId, userId);
    if (!check.ok) return check;
    return {
      ok: true,
      reservationId: check.resa.id,
      produitId: check.resa.produitId || null,
      fournisseurId: check.resa.fournisseurId,
      clientId: check.resa.clientId
    };
  }

  if (produitId) {
    const produit = await Produit.findByPk(Number(produitId), {
      include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'userId'] }]
    });
    if (!produit) return { ok: false, status: 404, message: 'Produit introuvable.' };
    if (!produit.fournisseurId) {
      return { ok: false, status: 400, message: 'Aucun partenaire associé à ce produit.' };
    }

    const estPartenaire = produit.fournisseur?.userId === userId;
    const clientId = estPartenaire ? Number(clientIdBody) : Number(userId);
    if (!clientId) {
      return { ok: false, status: 400, message: 'clientId requis pour répondre.' };
    }
    if (!estPartenaire && clientId !== Number(userId)) {
      return { ok: false, status: 403, message: 'Action non autorisée.' };
    }

    return {
      ok: true,
      reservationId: null,
      produitId: produit.id,
      fournisseurId: produit.fournisseurId,
      clientId
    };
  }

  return { ok: false, status: 400, message: 'reservationId ou produitId requis.' };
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
      const apercu =
        m.type === 'audio' || m.audioUrl
          ? '🎙️ Message vocal'
          : m.contenu || '';

      if (!fils.has(cle)) {
        fils.set(cle, {
          produitId: m.produitId,
          clientId: m.clientId,
          produit: m.produitMessage || null,
          client: m.clientMessage || null,
          dernierMessage: apercu,
          dernierType: m.type || 'text',
          dernierAudioUrl: m.audioUrl || null,
          dernierEnvoi: m.createdAt,
          nonLus: 0
        });
      }
      if (!m.lu && m.senderId !== req.user.id) {
        fils.get(cle).nonLus += 1;
      }
    }

    return res.json({ success: true, data: [...fils.values()] });
  } catch (_err) {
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
  } catch (_err) {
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
  } catch (_err) {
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
  } catch (_err) {
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// ── POST /api/messages/audio ───────────────────────────────────
router.post('/audio', protect, uploadAudio.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Fichier audio manquant.' });
    }

    const cible = await resoudreCibleMessage({
      reservationId: req.body.reservationId,
      produitId: req.body.produitId,
      clientIdBody: req.body.clientId,
      userId: req.user.id
    });
    if (!cible.ok) {
      return res.status(cible.status).json({ success: false, message: cible.message });
    }

    const msg = await Message.create({
      reservationId: cible.reservationId,
      produitId: cible.produitId,
      fournisseurId: cible.fournisseurId,
      clientId: cible.clientId,
      senderId: req.user.id,
      type: 'audio',
      audioUrl: `/uploads/vocaux/${req.file.filename}`,
      duree: Math.max(0, Number(req.body.duree) || 0),
      contenu: (req.body.contenu || 'Message vocal').trim()
    });

    const complet = await Message.findByPk(msg.id, { include: [INCLUDE_EXPEDITEUR] });
    return res.status(201).json({ success: true, data: complet });
  } catch (err) {
    const status = err?.message === 'Format audio non supporté.' ? 400 : 500;
    return res.status(status).json({
      success: false,
      message: err?.message || 'Erreur upload vocal.'
    });
  }
});

// ── POST /api/messages ─────────────────────────────────────────
router.post('/', protect, async (req, res) => {
  try {
    const {
      reservationId,
      produitId,
      clientId: clientIdBody,
      contenu,
      type = 'text',
      audioUrl = null,
      duree = 0
    } = req.body;

    const texteNet = typeof contenu === 'string' ? contenu.trim() : '';
    const estVocal = type === 'audio' || Boolean(audioUrl);

    if (!texteNet && !estVocal) {
      return res.status(400).json({ success: false, message: 'Message vide.' });
    }

    const cible = await resoudreCibleMessage({
      reservationId,
      produitId,
      clientIdBody,
      userId: req.user.id
    });
    if (!cible.ok) {
      return res.status(cible.status).json({ success: false, message: cible.message });
    }

    const msg = await Message.create({
      reservationId: cible.reservationId,
      produitId: cible.produitId,
      fournisseurId: cible.fournisseurId,
      clientId: cible.clientId,
      senderId: req.user.id,
      type: estVocal ? 'audio' : 'text',
      audioUrl: estVocal ? audioUrl : null,
      duree: estVocal ? Math.max(0, Number(duree) || 0) : null,
      contenu: texteNet || 'Message vocal'
    });

    const complet = await Message.findByPk(msg.id, { include: [INCLUDE_EXPEDITEUR] });
    return res.status(201).json({ success: true, data: complet });
  } catch (_err) {
    return res.status(500).json({ success: false, message: 'Erreur envoi.' });
  }
});

module.exports = router;