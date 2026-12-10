const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const router = express.Router();

const { BadgeOrder, Fournisseur, Service, User } = require('../models');
const { verifyBadgeByKanariId } = require('../controllers/badgeOrderController');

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

// 1. Créer une demande de badge : catégorie, service et rôle imposés côté serveur (non choisis par l'utilisateur)
router.post('/', protect, async (req, res) => {
  try {
    const { promoCode, supportType, zoneIntervention, amount = 0 } = req.body;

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
    const isPartner =
      Boolean(fournisseur) ||
      ['fournisseur', 'prestataire', 'partenaire'].includes(
        String(req.user.role || '').toLowerCase()
      );

    const accountType = isAdmin ? 'admin' : isPartner ? 'partenaire' : 'client';
    const verifiedName = String(req.user.nom || '').trim();

    if (!verifiedName) {
      return res.status(400).json({
        message: 'Identité du compte introuvable pour générer le badge.',
      });
    }

    const assignedServiceName = fournisseur?.serviceFournisseur?.nom || '';
    const assignedCategory = isAdmin
      ? 'Coordination & Supervision'
      : isPartner
        ? assignedServiceName || 'Expertise Référencée'
        : 'Espace Membre Kanari';

    const assignedRole = isAdmin
      ? 'Coordinateur Réseau'
      : isPartner
        ? 'Professionnel Référencé'
        : 'Membre Vérifié';

    const assignedActivities = parseActivities(
      assignedServiceName || assignedCategory
    );

    const kanariId = generateKanariId(accountType);

    const order = await BadgeOrder.create({
      kanariId,
      userId: req.user.id,
      fournisseurId: fournisseur ? fournisseur.id : null,
      accountType,
      fullName: verifiedName,
      badgeRole: assignedRole,
      metier: assignedServiceName || assignedCategory,
      category: assignedCategory,
      activities: assignedActivities,
      photoUrl: req.user.avatar || null,
      zoneIntervention: String(
        zoneIntervention || req.user.ville || 'Niamey'
      ).trim(),
      promoCode: String(promoCode).trim().toUpperCase(),
      supportType: String(
        supportType || 'Consultation Numérique'
      ).trim(),
      amount: Math.max(0, Number(amount) || 0),
      badgePaid: false,
      badgeStatus: 'EN_ATTENTE',
      paidAt: null,
      status: 'PENDING_PAYMENT',
    });

    return res.status(201).json({
      message:
        'Demande de badge transmise à l’administration pour validation officielle.',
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
    return res.status(500).json({
      message: 'Impossible d’enregistrer la demande de badge pour le moment.',
    });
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
    return res.status(500).json({
      message: 'Impossible de charger vos badges.',
    });
  }
});

// 3. Vérification publique déléguée au contrôleur unique
router.get('/verify/:kanariId', optionalProtect, verifyBadgeByKanariId);

// 4. Admin : attribuer ou mettre à jour officiellement catégorie, service, rôle et activités
router.patch('/:id/assign', protect, adminOnly, async (req, res) => {
  try {
    const order = await BadgeOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Badge introuvable.' });
    }

    const { badgeRole, metier, category, activities, badgeStatus } = req.body;

    if (typeof badgeRole === 'string' && badgeRole.trim()) {
      order.badgeRole = badgeRole.trim();
    }
    if (typeof category === 'string' && category.trim()) {
      order.category = category.trim();
    }
    if (typeof metier === 'string' && metier.trim()) {
      order.metier = metier.trim();
    } else if (typeof category === 'string' && category.trim()) {
      order.metier = category.trim();
    }
    if (activities !== undefined) {
      order.activities = parseActivities(
        activities,
        order.metier || order.category
      );
    }
    if (typeof badgeStatus === 'string' && badgeStatus.trim()) {
      order.badgeStatus = badgeStatus.trim().toUpperCase();
    }

    await order.save();

    return res.json({
      message: 'Attribution officielle mise à jour par l’administration.',
      order,
    });
  } catch (error) {
    console.error('Erreur PATCH /api/badge-orders/:id/assign :', error);
    return res.status(500).json({
      message: 'Erreur lors de l’attribution administrative du badge.',
    });
  }
});

// 5. Admin : marquer le badge comme payé / validé
router.patch('/:id/mark-paid', protect, adminOnly, async (req, res) => {
  try {
    const order = await BadgeOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Commande de badge introuvable.' });
    }

    order.badgePaid = true;
    order.badgeStatus = 'ACTIF';
    order.paidAt = order.paidAt || new Date();
    if (order.status === 'PENDING_PAYMENT') {
      order.status = 'PAID_TO_PRINT';
    }

    await order.save();

    return res.json({
      message: 'Badge validé et marqué comme payé.',
      order,
    });
  } catch (error) {
    console.error('Erreur PATCH /api/badge-orders/:id/mark-paid :', error);
    return res.status(500).json({ message: 'Erreur lors de la validation.' });
  }
});

// 6. Admin : mettre à jour le statut de production/retrait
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
      order.badgeStatus = 'ACTIF';
      order.paidAt = order.paidAt || new Date();
    }

    await order.save();

    return res.json({
      message: 'Statut de la commande mis à jour.',
      order,
    });
  } catch (error) {
    console.error('Erreur PATCH /api/badge-orders/:id/status :', error);
    return res.status(500).json({ message: 'Erreur lors de la mise à jour.' });
  }
});

// 7. Admin : lister toutes les commandes de badges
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
    return res.status(500).json({ message: 'Impossible de charger la liste.' });
  }
});

module.exports = router;