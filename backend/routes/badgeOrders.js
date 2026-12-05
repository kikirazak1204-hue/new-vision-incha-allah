const express = require('express');
const crypto = require('crypto');
const router = express.Router();

// Adapte cet import selon ton fichier d'initialisation Sequelize (ex: ../models)
const { BadgeOrder } = require('../models');

// Optionnel : décommente et adapte selon tes middlewares existants
// const { verifyToken, requireAdmin } = require('../middlewares/auth');

function generateKanariId() {
  const year = new Date().getFullYear();
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `KNR-${year}-${randomPart}`;
}

// 1. Enregistrer une demande de badge
router.post('/', async (req, res) => {
  try {
    const {
      fullName,
      badgeRole,
      category,
      promoCode,
      supportType,
      amount = 0,
      userId = null,
    } = req.body;

    if (!fullName || !category || !promoCode) {
      return res.status(400).json({
        message: 'Les champs fullName, category et promoCode sont requis.',
      });
    }

    const kanariId = (req.body.kanariId || '').trim() || generateKanariId();

    const order = await BadgeOrder.create({
      kanariId,
      userId,
      fullName: fullName.trim(),
      badgeRole: badgeRole || 'Partenaire Certifié',
      category: category.trim(),
      promoCode: promoCode.trim().toUpperCase(),
      supportType: supportType || 'Carte PVC Rigide (85,6 × 54 mm)',
      amount: Number(amount) || 0,
      badgePaid: false,
      status: 'PENDING_PAYMENT',
    });

    return res.status(201).json({
      message: 'Demande de badge enregistrée.',
      order,
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        message: 'Un badge avec cet identifiant existe déjà.',
      });
    }
    console.error('Erreur POST /api/badge-orders :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// 2. Vérification publique d'un badge (lors du scan du QR code)
router.get('/verify/:kanariId', async (req, res) => {
  try {
    const order = await BadgeOrder.findOne({
      where: { kanariId: req.params.kanariId.trim() },
      attributes: [
        'kanariId',
        'fullName',
        'badgeRole',
        'category',
        'promoCode',
        'badgePaid',
        'status',
        'createdAt',
      ],
    });

    if (!order) {
      return res.status(404).json({
        valid: false,
        message: 'Badge introuvable dans le registre officiel Kanari.',
      });
    }

    return res.json({
      valid: true,
      badge: order,
    });
  } catch (error) {
    console.error('Erreur GET /api/badge-orders/verify/:kanariId :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// 3. Marquer le badge comme payé (débloque l'impression officielle)
router.patch('/:id/mark-paid', async (req, res) => {
  try {
    // Exemple de contrôle admin si tu utilises req.user :
    // if (req.user && req.user.role !== 'admin' && !req.user.isAdmin && !req.user.roleAdmin) {
    //   return res.status(403).json({ message: 'Accès réservé à l’administrateur.' });
    // }

    const order = await BadgeOrder.findByPk(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Commande de badge introuvable.' });
    }

    order.badgePaid = true;
    order.paidAt = new Date();
    order.status = order.status === 'DELIVERED' ? 'DELIVERED' : 'PAID_TO_PRINT';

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

// 4. Lister toutes les demandes (pour le suivi admin / point de retrait)
router.get('/', async (req, res) => {
  try {
    const orders = await BadgeOrder.findAll({
      order: [['createdAt', 'DESC']],
    });
    return res.json(orders);
  } catch (error) {
    console.error('Erreur GET /api/badge-orders :', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

module.exports = router;