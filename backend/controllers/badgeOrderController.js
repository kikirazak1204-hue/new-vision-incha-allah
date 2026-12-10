const { BadgeOrder, User, Fournisseur, Service } = require('../models');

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

function extractExactService(order, profil, service) {
  const candidates = [
    service?.nom,
    order?.serviceNom,
    order?.metier,
    profil?.serviceNom,
    profil?.metier,
    order?.category,
    profil?.nomEntreprise,
  ];

  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
}

const verifyBadgeByKanariId = async (req, res) => {
  try {
    const kanariId = String(req.params.kanariId || '').trim().toUpperCase();
    if (!kanariId) {
      return res.status(400).json({
        valid: false,
        message: 'Identifiant de badge manquant.',
      });
    }

    const order = await BadgeOrder.findOne({
      where: { kanariId },
      include: [
        {
          model: User,
          as: 'userBadgeOrder',
          attributes: ['id', 'nom', 'telephone', 'avatar', 'ville', 'verified', 'role'],
          include: [
            {
              model: Fournisseur,
              as: 'profilFournisseur',
              attributes: ['id', 'serviceId', 'nomEntreprise', 'quartier', 'statut'],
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
        message: 'Aucun badge officiel trouvé pour cet identifiant.',
      });
    }

    const user = order.userBadgeOrder || null;
    const profil = user?.profilFournisseur || null;
    const service = profil?.serviceFournisseur || null;
    const fournisseurId = order.fournisseurId || profil?.id || null;
    const partnerProfileUrl = fournisseurId
      ? `/fournisseur-profil/${fournisseurId}`
      : null;

    const exactService = extractExactService(order, profil, service);
    const activitiesList = parseActivities(
      order.activities,
      exactService || ''
    );

    const resolvedAccountType =
      order.accountType ||
      (user?.role === 'admin'
        ? 'admin'
        : fournisseurId ||
            ['fournisseur', 'prestataire', 'partenaire'].includes(
              String(user?.role || '').toLowerCase()
            )
          ? 'partenaire'
          : 'client');

    const badgePayload = {
      kanariId: order.kanariId,
      fullName:
        order.fullName || user?.nom || profil?.nomEntreprise || 'Membre Kanari',
      accountType: resolvedAccountType,
      badgeRole: order.badgeRole || null,
      serviceNom: exactService,
      metier: exactService,
      category: exactService,
      activities: activitiesList,
      telephone: user?.telephone || null,
      badgePaid: Boolean(order.badgePaid),
      badgeStatus:
        order.badgeStatus || (order.badgePaid ? 'ACTIF' : 'EN_ATTENTE'),
      status:
        order.status || (order.badgePaid ? 'PAID_TO_PRINT' : 'PENDING_PAYMENT'),
      ville: order.zoneIntervention || profil?.quartier || user?.ville || 'Niamey',
      fournisseurId,
      partnerProfileUrl,
      avatar: order.photoUrl || user?.avatar || null,
      verified: Boolean(
        order.badgePaid || user?.verified || profil?.statut === 'CONFORME'
      ),
      issuedAt: order.createdAt,
    };

    return res.status(200).json({
      valid: true,
      badge: badgePayload,
    });
  } catch (err) {
    console.error('❌ Erreur verifyBadgeByKanariId:', err.message);
    return res.status(500).json({
      valid: false,
      message: 'Erreur serveur lors de la vérification du badge.',
    });
  }
};

module.exports = { verifyBadgeByKanariId };