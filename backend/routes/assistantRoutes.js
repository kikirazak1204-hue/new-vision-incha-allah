const express = require('express');
const { handleIncomingMessage } = require('../ai/assistantEngine');
const { downloadWhatsAppMedia } = require('../ai/mediaService');
const { exportPartnersToExcel, exportMissionsToExcel } = require('../services/exportService');
const { sendPartnerGroupInvite, sendWhatsAppText } = require('../services/automationNotify');

function createAssistantRouter(models) {
  const router = express.Router();
  const { ConversationState, PartnerDraft, PartnerModel, MissionModel, AutomationLog } = models;

  // 1. Chat App Web (kanarie.vercel.app)
  router.post('/assistant/message', async (req, res) => {
    try {
      const { contactId, text, mediaUrl } = req.body || {};
      if (!contactId) {
        return res.status(400).json({ ok: false, error: 'contactId requis' });
      }
      const result = await handleIncomingMessage({
        models,
        source: 'app',
        contactId,
        text: text || '',
        mediaUrl: mediaUrl || null,
      });
      return res.json({ ok: true, ...result });
    } catch (err) {
      console.error('[assistant/message]', err);
      return res.status(500).json({ ok: false, error: 'Erreur interne assistant' });
    }
  });

  // 2. Webhook WhatsApp Cloud API — Vérification
  router.get('/webhook/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  });

  // 2b. Webhook WhatsApp Cloud API — Réception messages & médias
  router.post('/webhook/whatsapp', async (req, res) => {
    res.sendStatus(200); // Acquittement immédiat requis par Meta

    try {
      const entry = req.body?.entry?.[0];
      const change = entry?.changes?.[0];
      const msg = change?.value?.messages?.[0];
      if (!msg) return;

      const from = msg.from;
      let text = '';
      let mediaUrl = null;

      if (msg.type === 'text') {
        text = msg.text?.body || '';
      } else if (msg.type === 'image') {
        const mediaId = msg.image?.id;
        text = msg.image?.caption || '';
        mediaUrl = await downloadWhatsAppMedia(mediaId, 'jpg');
      } else if (msg.type === 'document') {
        const mediaId = msg.document?.id;
        text = msg.document?.caption || '';
        mediaUrl = await downloadWhatsAppMedia(mediaId, 'pdf');
      }

      const result = await handleIncomingMessage({
        models,
        source: 'whatsapp',
        contactId: from,
        text,
        mediaUrl,
      });

      if (!result.paused && result.reply) {
        await sendWhatsAppText(from, result.reply);
      }
    } catch (err) {
      console.error('[webhook/whatsapp]', err);
    }
  });

  // 3. Pause / Reprise manuelle par le coordinateur
  router.post('/assistant/pause', async (req, res) => {
    try {
      const { source = 'whatsapp', contactId, isPaused = true } = req.body || {};
      if (!contactId) return res.status(400).json({ ok: false, error: 'contactId requis' });

      const [conv] = await ConversationState.findOrCreate({
        where: { source, contactId: String(contactId) },
        defaults: { source, contactId: String(contactId), isPaused: Boolean(isPaused) },
      });
      await conv.update({ isPaused: Boolean(isPaused) });
      return res.json({ ok: true, contactId, isPaused: conv.isPaused });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  // 4. Exports Excel directs (.xlsx)
  router.get('/exports/partners.xlsx', async (req, res) => {
    try {
      const partners = PartnerModel && typeof PartnerModel.findAll === 'function'
        ? await PartnerModel.findAll({ raw: true })
        : [];
      const drafts = await PartnerDraft.findAll({ raw: true });
      const buffer = await exportPartnersToExcel(partners, drafts);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="kanari-partenaires.xlsx"');
      return res.send(Buffer.from(buffer));
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  router.get('/exports/missions.xlsx', async (req, res) => {
    try {
      const missions = MissionModel && typeof MissionModel.findAll === 'function'
        ? await MissionModel.findAll({ raw: true })
        : [];
      const buffer = await exportMissionsToExcel(missions);

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="kanari-missions.xlsx"');
      return res.send(Buffer.from(buffer));
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  // 5. Validation humaine d'un brouillon partenaire + envoi du lien groupe WhatsApp
  router.post('/partner-drafts/:id/validate', async (req, res) => {
    try {
      const draft = await PartnerDraft.findByPk(req.params.id);
      if (!draft) return res.status(404).json({ ok: false, error: 'Brouillon introuvable' });

      await draft.update({ status: 'VALIDE' });
      await sendPartnerGroupInvite(draft);

      if (AutomationLog) {
        await AutomationLog.create({
          action: 'PARTNER_DRAFT_VALIDATED',
          source: 'coordinator',
          payload: { draftId: draft.id, phone: draft.phone },
        });
      }

      return res.json({ ok: true, draft });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  return router;
}

module.exports = { createAssistantRouter };