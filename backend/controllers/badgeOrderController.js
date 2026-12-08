const { BadgeOrder, User, Fournisseur, Service } = require('../models');

const verifyBadgeByKanariId = async (req, res) => {
  try {
    const kanariId = String(req.params.kanariId || '').trim().toUpperCase();
    if (!kanariId) {
      return res.status(400).json({
        valid: false,
        message: 'Identifiant de badge manquant.'
      });
    }

    const order = await BadgeOrder.findOne({
      where: { kanariId },
      attributes: [
        'id',
        'kanariId',
        'userId',
        'fullName',
        'badgeRole',
        'category',
        'badgePaid',
        'status',
        'createdAt'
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
              attributes: ['id', 'serviceId', 'nomEntreprise', 'quartier', 'statut'],
              include: [
                {
                  model: Service,
                  as: 'serviceFournisseur',
                  attributes: ['id', 'nom']
                }
              ]
            }
          ]
        }
      ]
    });

    if (!order) {
      return res.status(404).json({
        valid: false,
        message: 'Aucun badge officiel trouvé pour cet identifiant.'
      });
    }

    const user = order.userBadgeOrder || null;
    const profil = user?.profilFournisseur || null;
    const service = profil?.serviceFournisseur || null;

    const badgePayload = {
      kanariId: order.kanariId,
      fullName: order.fullName || user?.nom || profil?.nomEntreprise || 'Membre Kanari',
      badgeRole: order.badgeRole || (profil ? 'Partenaire Certifié' : 'Membre Officiel'),
      category: order.category || service?.nom || 'Service Kanari',
      badgePaid: Boolean(order.badgePaid),
      status: order.status || (order.badgePaid ? 'VALIDE' : 'EN_ATTENTE'),
      ville: profil?.quartier || user?.ville || 'Niamey',
      fournisseurId: profil?.id || null,
      serviceNom: service?.nom || order.category || null,
      avatar: user?.avatar || null,
      verified: Boolean(order.badgePaid || user?.verified || profil?.statut === 'CONFORME'),
      issuedAt: order.createdAt
    };

    return res.status(200).json({
      valid: true,
      badge: badgePayload
    });
  } catch (err) {
    console.error('❌ Erreur verifyBadgeByKanariId:', err.message);
    return res.status(500).json({
      valid: false,
      message: 'Erreur serveur lors de la vérification du badge.'
    });
  }
};

module.exports = { verifyBadgeByKanariId };