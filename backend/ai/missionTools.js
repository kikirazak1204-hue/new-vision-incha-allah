const { notifyCoordinator } = require('../services/automationNotify');

/**
 * Trie et renvoie au maximum 3 partenaires compatibles (jamais tout le monde)
 */
async function findShortlistPartners({ PartnerModel, serviceType, quartier }) {
  if (!PartnerModel || typeof PartnerModel.findAll !== 'function') {
    return [];
  }

  const where = {};
  if (serviceType) {
    where.service = serviceType;
  }

  const rows = await PartnerModel.findAll({
    where,
    limit: 25,
  });

  const q = String(quartier || '').toLowerCase().trim();
  const scored = rows.map((p) => {
    const raw = p.get ? p.get({ plain: true }) : p;
    const pQuartier = String(raw.quartier || raw.zone || '').toLowerCase();
    const score = (q && pQuartier.includes(q) ? 10 : 0) + Number(raw.note || raw.rating || 0);
    return { raw, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((item) => item.raw);
}

/**
 * Enregistre un brouillon d'inscription partenaire (validation humaine obligatoire)
 */
async function createPendingPartnerDraft({
  PartnerDraft,
  AutomationLog,
  phone,
  collected = {},
  documentUrl = null,
}) {
  const existing = await PartnerDraft.findOne({
    where: { phone, status: 'EN_ATTENTE_VALIDATION' },
    order: [['createdAt', 'DESC']],
  });

  let draft;
  if (existing) {
    const docs = Array.isArray(existing.documentsUrls) ? [...existing.documentsUrls] : [];
    if (documentUrl && !docs.includes(documentUrl)) docs.push(documentUrl);

    await existing.update({
      fullName: collected.fullName || existing.fullName,
      serviceType: collected.serviceType || existing.serviceType,
      quartier: collected.quartier || existing.quartier,
      experience: collected.experience || existing.experience,
      documentsUrls: docs,
    });
    draft = existing;
  } else {
    draft = await PartnerDraft.create({
      phone,
      fullName: collected.fullName || null,
      serviceType: collected.serviceType || null,
      quartier: collected.quartier || null,
      experience: collected.experience || null,
      documentsUrls: documentUrl ? [documentUrl] : [],
      status: 'EN_ATTENTE_VALIDATION',
    });
  }

  if (AutomationLog) {
    await AutomationLog.create({
      action: 'PARTNER_DRAFT_SAVED',
      source: 'assistant',
      payload: { draftId: draft.id, phone, serviceType: draft.serviceType },
    });
  }

  await notifyCoordinator({
    title: 'Nouveau brouillon partenaire',
    details: `ID #${draft.id} | ${draft.fullName || 'Sans nom'} | ${draft.serviceType || '?'} | ${draft.quartier || '?'} | Tél: ${phone}`,
    reservation: null,
  });

  return draft;
}

/**
 * Crée une mission/commande (si le modèle existe) + journalise + alerte la coordination
 */
async function createMissionAndNotify({
  MissionModel,
  PartnerModel,
  AutomationLog,
  contactId,
  source,
  collected = {},
}) {
  let mission = null;
  const payload = {
    clientTelephone: contactId,
    serviceNom: collected.serviceType || 'Intervention',
    quartier: collected.quartier || '',
    description: [
      collected.description,
      collected.dimensions ? `Dimensions: ${collected.dimensions}` : null,
      collected.retouches ? `Retouches: ${collected.retouches}` : null,
    ]
      .filter(Boolean)
      .join(' | '),
    statut: 'EN_ATTENTE_COORDINATION',
  };

  if (MissionModel && typeof MissionModel.create === 'function') {
    try {
      mission = await MissionModel.create(payload);
    } catch (err) {
      console.error('[missionTools] MissionModel.create ignoré/erreur:', err.message);
    }
  }

  const shortlist = await findShortlistPartners({
    PartnerModel,
    serviceType: collected.serviceType,
    quartier: collected.quartier,
  });

  if (AutomationLog) {
    await AutomationLog.create({
      action: 'MISSION_CREATED',
      source,
      payload: {
        missionId: mission ? mission.id : null,
        contactId,
        shortlistIds: shortlist.map((p) => p.id),
      },
    });
  }

  const shortlistSummary = shortlist.length
    ? shortlist.map((p) => `${p.nom || p.fullName || p.id} (${p.quartier || 'Niamey'})`).join(', ')
    : 'Aucun partenaire filtré automatiquement';

  await notifyCoordinator({
    title: mission ? `Nouvelle mission #${mission.id}` : 'Nouvelle demande mission',
    details: `Source: ${source} | Client: ${contactId} | Service: ${payload.serviceNom} | Quartier: ${payload.quartier} | Top 3: ${shortlistSummary}`,
    reservation: mission
      ? {
          id: mission.id,
          clientNom: contactId,
          telephone: contactId,
          serviceNom: payload.serviceNom,
          description: payload.description,
          createdAt: mission.createdAt,
        }
      : null,
  });

  return { mission, shortlist };
}

async function getMissionStatus({ MissionModel, missionId }) {
  if (!MissionModel || !missionId) return null;
  return MissionModel.findByPk(missionId);
}

module.exports = {
  findShortlistPartners,
  createPendingPartnerDraft,
  createMissionAndNotify,
  getMissionStatus,
};