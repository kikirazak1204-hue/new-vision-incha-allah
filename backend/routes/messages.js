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
  attributes: ['id', 'nom', 'role'],
  required: false
};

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

function logSqlError(contexte, err) {
  console.error(`❌ ${contexte}:`, err?.parent?.sqlMessage || err?.message || err);
}

function normaliserType(type, audioUrl) {
  if (type === 'audio' || Boolean(audioUrl)) return 'audio';
  return 'texte';
}

function isAdminUser(user) {
  if (!user) return false;
  return user.role === 'admin' || Boolean(user.roleAdmin || user.habilitationAdmin);
}

async function verifierAccesReservation(reservationId, user) {
  const resa = await Reservation.findByPk(reservationId, {
    include: [{ model: Fournisseur, as: 'prestataire', attributes: ['id', 'userId'], required: false }]
  });
  if (!resa) return { ok: false, status: 404, message: 'Réservation introuvable.' };
  const estClient = Number(resa.clientId) === Number(user.id);
  const estPartenaire = Number(resa.prestataire?.userId) === Number(user.id);
  if (!estClient && !estPartenaire && !isAdminUser(user)) {
    return { ok: false, status: 403, message: 'Accès refusé à cette discussion.' };
  }
  return { ok: true, resa };
}

async function resoudreCibleMessage({ reservationId, produitId, clientIdBody, user }) {
  if (reservationId) {
    const check = await verifierAccesReservation(Number(reservationId), user);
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
      include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'userId'], required: false }]
    });
    if (!produit) return { ok: false, status: 404, message: 'Produit introuvable.' };
    if (!produit.fournisseurId) {
      return { ok: false, status: 400, message: 'Aucun partenaire associé à ce produit.' };
    }

    const estPartenaire = Number(produit.fournisseur?.userId) === Number(user.id);
    const estAdmin = isAdminUser(user);
    const clientId =
      estPartenaire || (estAdmin && clientIdBody)
        ? Number(clientIdBody)
        : Number(user.id);

    if (!clientId) {
      return { ok: false, status: 400, message: 'clientId requis pour répondre.' };
    }
    if (!estPartenaire && !estAdmin && clientId !== Number(user.id)) {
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
        { model: Produit, as: 'produitMessage', attributes: ['id', 'nom', 'prix', 'image'], required: false },
        { model: User, as: 'clientMessage', attributes: ['id', 'nom', 'role'], required: false }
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
          dernierType: m.type || 'texte',
          dernierAudioUrl: m.audioUrl || null,
          dernierEnvoi: m.createdAt,
          nonLus: 0
        });
      }
      if (!m.lu && Number(m.senderId) !== Number(req.user.id)) {
        fils.get(cle).nonLus += 1;
      }
    }

    return res.json({ success: true, data: [...fils.values()] });
  } catch (err) {
    logSqlError('GET /conversations-partenaire', err);
    return res.status(500).json({ success: false, message: 'Erreur chargement conversations.' });
  }
});

// ── GET /api/messages/non-lus/:reservationId ───────────────────
router.get('/non-lus/:reservationId', protect, async (req, res) => {
  try {
    const reservationId = Number(req.params.reservationId);
    if (!Number.isInteger(reservationId) || reservationId <= 0) {
      return res.status(400).json({ success: false, message: 'ID réservation invalide.' });
    }
    const check = await verifierAccesReservation(reservationId, req.user);
    if (!check.ok) return res.status(check.status).json({ success: false, message: check.message });

    const count = await Message.count({
      where: {
        reservationId,
        lu: false,
        senderId: { [Op.ne]: req.user.id }
      }
    });
    return res.json({ success: true, count });
  } catch (err) {
    logSqlError('GET /non-lus/:reservationId', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// ── GET /api/messages/produit/:produitId ───────────────────────
router.get('/produit/:produitId', protect, async (req, res) => {
  try {
    const produitId = Number(req.params.produitId);
    if (!Number.isInteger(produitId) || produitId <= 0) {
      return res.status(400).json({ success: false, message: 'ID produit invalide.' });
    }
    const produit = await Produit.findByPk(produitId, {
      include: [{ model: Fournisseur, as: 'fournisseur', attributes: ['id', 'userId'], required: false }]
    });
    if (!produit) return res.status(404).json({ success: false, message: 'Produit introuvable.' });

    const estPartenaire = Number(produit.fournisseur?.userId) === Number(req.user.id);
    const estAdmin = isAdminUser(req.user);
    const clientId =
      estPartenaire || (estAdmin && req.query.clientId)
        ? Number(req.query.clientId)
        : Number(req.user.id);

    if (!clientId) {
      return res.status(400).json({ success: false, message: 'clientId requis pour le partenaire.' });
    }
    if (!estPartenaire && !estAdmin && clientId !== Number(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Accès refusé à cette discussion.' });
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
    logSqlError('GET /produit/:produitId', err);
    return res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// ── GET /api/messages/:reservationId ──────────────────────────
router.get('/:reservationId', protect, async (req, res) => {
  try {
    const reservationId = Number(req.params.reservationId);
    if (!Number.isInteger(reservationId) || reservationId <= 0) {
      return res.status(400).json({ success: false, message: 'ID réservation invalide.' });
    }
    const check = await verifierAccesReservation(reservationId, req.user);
    if (!check.ok) return res.status(check.status).json({ success: false, message: check.message });

    const messages = await Message.findAll({
      where: { reservationId },
      include: [INCLUDE_EXPEDITEUR],
      order: [['createdAt', 'ASC']]
    });

    await Message.update(
      { lu: true },
      { where: { reservationId, lu: false, senderId: { [Op.ne]: req.user.id } } }
    );

    return res.json({ success: true, data: messages });
  } catch (err) {
    logSqlError('GET /:reservationId', err);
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
      user: req.user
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
    return res.status(201).json({ success: true, data: complet || msg });
  } catch (err) {
    logSqlError('POST /audio', err);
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
      type = 'texte',
      audioUrl = null,
      duree = 0
    } = req.body;

    const texteNet = typeof contenu === 'string' ? contenu.trim() : '';
    const typeFinal = normaliserType(type, audioUrl);

    if (!texteNet && typeFinal !== 'audio') {
      return res.status(400).json({ success: false, message: 'Message vide.' });
    }

    const cible = await resoudreCibleMessage({
      reservationId,
      produitId,
      clientIdBody,
      user: req.user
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
      type: typeFinal,
      audioUrl: typeFinal === 'audio' ? audioUrl : null,
      duree: typeFinal === 'audio' ? Math.max(0, Number(duree) || 0) : null,
      contenu: texteNet || 'Message vocal'
    });

    const complet = await Message.findByPk(msg.id, { include: [INCLUDE_EXPEDITEUR] });
    return res.status(201).json({ success: true, data: complet || msg });
  } catch (err) {
    logSqlError('POST /', err);
    return res.status(500).json({ success: false, message: 'Erreur envoi.' });
  }
});

module.exports = router;