const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const router = express.Router();

const { BadgeOrder, User, Fournisseur, Service } = require('../models');

function loadAuthMiddleware() {
  const candidates = [
    '../middleware/authMiddleware',
    '../middleware/auth',
    '../middlewares/authMiddleware',
    '../middlewares/auth',
  ];
  for (const relPath of candidates) {
    const fullPath = path.join(__dirname, `${relPath}.js`);
    if (fs.existsSync(fullPath)) {
      return require(relPath);
    }
  }
  throw new Error('Middleware auth introuvable dans backend/middleware.');
}

const { protect, optionalProtect, adminOnly } = loadAuthMiddleware();

const ALLOWED_STATUSES = [
  'PENDING_PAYMENT',
  'PAID_TO_PRINT',
  'READY_FOR_PICKUP',
  'DELIVERED',
];

function generateKanariId(accountType = 'client') {
  const year = new Date().getFullYear();
  const prefix =
    accountType === 'admin'
      ? 'ADM'
      : accountType === 'partenaire'
        ? 'PRT'
        : 'CLI';
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KNR-${prefix}-${year}-${randomPart}`;
}

function parseActivities(rawInput, fallbackText = '') {
  const items = [];

  if (Array.isArray(rawInput)) {
    for (const entry of rawInput) {
      if (typeof entry === 'string' && entry.trim()) {
        items.push(entry.trim());
      } else if (entry && typeof entry === 'object') {
        const label = entry.nom || entry.name || entry.titre || entry.label;
        if (label) items.push(String(label).trim());
      }
    }
  } else if (typeof rawInput === 'string' && rawInput.trim()) {
    for (const part of rawInput.split(/[,;/|]+/)) {
      if (part.trim()) items.push(part.trim());
    }
  }

  if (items.length === 0 && typeof fallbackText === 'string' && fallbackText.trim()) {
    for (const part of fallbackText.split(/[,;/|]+/)) {
      if (part.trim()) items.push(part.trim());
    }
  }

  const seen = new Set();
  return items.filter((it) => {
    const key = it.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// 1. Créer une commande de badge (utilisateur connecté uniquement)
router.post('/', protect, async (req, res) => {
  try {
    const {
      fullName,
      badgeRole,
      metier,
      category,
      activities,
      promoCode,
      supportType,
      photoUrl,
      zoneIntervention,
      amount = 0,
    } = req.body;

    if (!promoCode) {
      return res.status(400).json({
        message: 'Le code promo ou code de parrainage est requis.',
      });
    }

    const fournisseur = await Fournisseur.findOne({
      where: { userId: req.user.id },
      include: [{ model: Service, as: 'serviceFournisseur' }],
    });

    const isAdmin = req.user.role === 'admin';
    const isPartner = Boolean(fournisseur) ||
      ['fournisseur', 'prestataire', 'partenaire'].includes(
        String(req.user.role || '').toLowerCase()
      );

    const accountType = isAdmin ? 'admin' : isPartner ? 'partenaire' : 'client';

    const verifiedName = isAdmin
      ? String(fullName || req.user.nom || '').trim()
      : String(req.user.nom || fullName || '').trim();

    const registeredServiceName = fournisseur?.serviceFournisseur?.nom || '';
    const resolvedMetier = String(
      metier || registeredServiceName || category || ''
    ).trim();

    const resolvedActivities = parseActivities(
      activities,
      resolvedMetier || category || registeredServiceName
    );

    const verifiedCategory = String(
      registeredServiceName ||
        category ||
        resolvedActivities[0] ||
        (accountType === 'admin'
          ? 'Coordination & Supervision'
          : accountType === 'partenaire'
            ? 'Prestation de Service'
            : 'Client Kanari')
    ).trim();

    if (!verifiedName) {
      return res.status(400).json({
        message: 'Le nom complet est requis pour générer le badge.',
      });
    }

    const defaultRole = isAdmin
      ? 'Coordinateur Réseau'
      : isPartner
        ? 'Partenaire Certifié'
        : 'Client Vérifié';

    const kanariId =
      isAdmin && req.body.kanariId
        ? String(req.body.kanariId).trim().toUpperCase()
        : generateKanariId(accountType);

    const order = await BadgeOrder.create({
      kanariId,
      userId: req.user.id,
      fournisseurId: fournisseur ? fournisseur.id : null,
      accountType,
      fullName: verifiedName,
      badgeRole: String(badgeRole || defaultRole).trim(),
      metier: resolvedMetier || verifiedCategory,
      category: verifiedCategory,
      activities: resolvedActivities,
      photoUrl: photoUrl ? String(photoUrl).trim() : null,
      zoneIntervention: String(
        zoneIntervention || req.user.ville || 'Niamey'
      ).trim(),
      promoCode: String(promoCode).trim().toUpperCase(),
      supportType: String(
        supportType || 'Carte PVC Rigide (85,6 × 54 mm)'
      ).trim(),
      amount: Math.max(0, Number(amount) || 0),
      badgePaid: false,
      paidAt: null,
      status: 'PENDING_PAYMENT',
    });

    return res.status(201).json({
      message: 'Demande de badge enregistrée avec succès.',
      order,
      fournisseurId: fournisseur ? fournisseur.id : null,
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        message: 'Un badge avec cet identifiant existe déjà.',
      });
    }
    console.error('Erreur POST /api/badge-orders :', error);
    return res.status(500).json({ message: 'Erreur serveur lors de la commande.' });
  }
});

// 2. Récupérer uniquement les commandes de l'utilisateur connecté
router.get('/my', protect, async (req, res) => {
  try {
    const orders = await BadgeOrder.findAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']],
    });
    return res.json(orders);
  } catch (error) {
    console.error('Erreur GET /api/badge-orders/my :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// 3. Vérification publique en lecture seule lors du scan du QR code
router.get('/verify/:kanariId', optionalProtect, async (req, res) => {
  try {
    const cleanId = String(req.params.kanariId || '').trim().toUpperCase();
    if (!cleanId) {
      return res.status(400).json({
        valid: false,
        message: 'Identifiant de badge manquant.',
      });
    }

    const order = await BadgeOrder.findOne({
      where: { kanariId: cleanId },
      include: [
        {
          model: User,
          as: 'userBadgeOrder',
          attributes: ['id', 'nom', 'avatar', 'ville', 'verified', 'role'],
          include: [
            {
              model: Fournisseur,
              as: 'profilFournisseur',
              attributes: ['id', 'serviceId'],
              include: [
                {
                  model: Service,
                  as: 'serviceFournisseur',
                  attributes: ['id', 'nom'],
                },
              ],
            },
          ],
        },
      ],
    });

    if (!order) {
      return res.status(404).json({
        valid: false,
        message: 'Badge introuvable dans le registre officiel Kanari.',
      });
    }

    const userData = order.userBadgeOrder || null;
    const fournisseurData = userData?.profilFournisseur || null;
    const fournisseurId = order.fournisseurId || fournisseurData?.id || null;
    const partnerProfileUrl = fournisseurId
      ? `/fournisseur-profil/${fournisseurId}`
      : null;

    const primaryCategory =
      fournisseurData?.serviceFournisseur?.nom ||
      order.metier ||
      order.category ||
      '';

    const activitiesList = parseActivities(
      order.activities,
      [order.metier, fournisseurData?.serviceFournisseur?.nom, order.category]
        .filter(Boolean)
        .join(', ')
    );

    const resolvedAccountType =
      order.accountType ||
      (userData?.role === 'admin'
        ? 'admin'
        : fournisseurId ||
            ['fournisseur', 'prestataire', 'partenaire'].includes(
              String(userData?.role || '').toLowerCase()
            )
          ? 'partenaire'
          : 'client');

    return res.json({
      valid: true,
      badge: {
        kanariId: order.kanariId,
        fullName: order.fullName,
        accountType: resolvedAccountType,
        badgeRole: order.badgeRole,
        metier: order.metier || primaryCategory,
        category: primaryCategory,
        activities: activitiesList,
        badgePaid: order.badgePaid,
        badgeStatus: order.badgeStatus || 'ACTIF',
        status: order.status,
        createdAt: order.createdAt,
        avatar: order.photoUrl || userData?.avatar || null,
        ville: order.zoneIntervention || userData?.ville || 'Niamey',
        accountVerified: Boolean(userData?.verified),
        fournisseurId,
        partnerProfileUrl,
      },
    });
  } catch (error) {
    console.error('Erreur GET /api/badge-orders/verify/:kanariId :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// 4. Admin : marquer le badge comme payé (débloque l'impression officielle)
router.patch('/:id/mark-paid', protect, adminOnly, async (req, res) => {
  try {
    const order = await BadgeOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Commande de badge introuvable.' });
    }

    order.badgePaid = true;
    order.paidAt = order.paidAt || new Date();
    if (order.status === 'PENDING_PAYMENT') {
      order.status = 'PAID_TO_PRINT';
    }

    await order.save();

    return res.json({
      message: 'Badge marqué comme payé. Impression autorisée.',
      order,
    });
  } catch (error) {
    console.error('Erreur PATCH /api/badge-orders/:id/mark-paid :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// 5. Admin : mettre à jour le statut de production/retrait
router.patch('/:id/status', protect, adminOnly, async (req, res) => {
  try {
    const nextStatus = String(req.body.status || '').trim().toUpperCase();
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ message: 'Statut de commande invalide.' });
    }

    const order = await BadgeOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Commande de badge introuvable.' });
    }

    order.status = nextStatus;
    if (nextStatus !== 'PENDING_PAYMENT' && !order.badgePaid) {
      order.badgePaid = true;
      order.paidAt = order.paidAt || new Date();
    }

    await order.save();

    return res.json({
      message: 'Statut de la commande mis à jour.',
      order,
    });
  } catch (error) {
    console.error('Erreur PATCH /api/badge-orders/:id/status :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// 6. Admin : lister toutes les commandes de badges
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const orders = await BadgeOrder.findAll({
      include: [
        {
          model: User,
          as: 'userBadgeOrder',
          attributes: ['id', 'nom', 'email', 'telephone', 'role'],
        },
      ],
      order: [['createdAt', 'DESC']],
    });
    return res.json(orders);
  } catch (error) {
    console.error('Erreur GET /api/badge-orders :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

module.exports = router;