const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const router = express.Router();

const { BadgeOrder, User, Fournisseur, Service } = require('../models');

// Chargement automatique du middleware d'authentification quel que soit le nom du dossier/fichier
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

function generateKanariId() {
  const year = new Date().getFullYear();
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KNR-${year}-${randomPart}`;
}

// 1. Créer une commande de badge (utilisateur connecté uniquement)
router.post('/', protect, async (req, res) => {
  try {
    const {
      fullName,
      badgeRole,
      category,
      promoCode,
      supportType,
      amount = 0,
    } = req.body;

    if (!promoCode) {
      return res.status(400).json({
        message: 'Le code promo ou code de parrainage est requis.',
      });
    }

    // Vérifier si l'utilisateur possède un profil Fournisseur enregistré
    const fournisseur = await Fournisseur.findOne({
      where: { userId: req.user.id },
      include: [{ model: Service, as: 'serviceFournisseur' }],
    });

    const isAdmin = req.user.role === 'admin';

    // Verrouillage anti-usurpation : pour un non-admin, on privilégie l'identité et le service enregistrés
    const verifiedName = isAdmin
      ? String(fullName || req.user.nom || '').trim()
      : String(req.user.nom || fullName || '').trim();

    const registeredServiceName = fournisseur?.serviceFournisseur?.nom || '';
    const verifiedCategory = isAdmin
      ? String(category || registeredServiceName || '').trim()
      : String(registeredServiceName || category || '').trim();

    if (!verifiedName || !verifiedCategory) {
      return res.status(400).json({
        message: 'Nom complet et catégorie de service requis pour générer le badge.',
      });
    }

    const defaultRole =
      fournisseur
        ? 'Prestataire Certifié'
        : req.user.role === 'admin'
          ? 'Coordination Kanari'
          : 'Partenaire Certifié';

    const kanariId =
      isAdmin && req.body.kanariId
        ? String(req.body.kanariId).trim().toUpperCase()
        : generateKanariId();

    const order = await BadgeOrder.create({
      kanariId,
      userId: req.user.id,
      fullName: verifiedName,
      badgeRole: String(badgeRole || defaultRole).trim(),
      category: verifiedCategory,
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
      attributes: [
        'kanariId',
        'userId',
        'fullName',
        'badgeRole',
        'category',
        'badgePaid',
        'status',
        'createdAt',
      ],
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
    const partnerProfileUrl = fournisseurData
      ? `/fournisseur/${fournisseurData.id}`
      : null;

    return res.json({
      valid: true,
      badge: {
        kanariId: order.kanariId,
        fullName: order.fullName,
        badgeRole: order.badgeRole,
        category:
          fournisseurData?.serviceFournisseur?.nom || order.category,
        badgePaid: order.badgePaid,
        status: order.status,
        createdAt: order.createdAt,
        avatar: userData?.avatar || null,
        ville: userData?.ville || 'Niamey',
        accountVerified: Boolean(userData?.verified),
        fournisseurId: fournisseurData?.id || null,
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