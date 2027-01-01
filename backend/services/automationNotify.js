const axios = require('axios');
const {
  envoyerNotificationPush,
  sendAdminNotificationEmail,
} = require('./notificationService'); // ton fichier existant
const { SERVICE_GROUP_LINKS } = require('../ai/promptConfig');

async function sendWhatsAppText(to, text) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId || !to) return false;

  await axios.post(
    `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: text },
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }
  );
  return true;
}

/**
 * Alerte coordinateur : réutilise ton Push FCM + Email existants, et WhatsApp si activé
 */
async function notifyCoordinator({ title, details = '', reservation = null, fcmToken = null }) {
  const adminEmail = process.env.ADMIN_EMAIL_USER || 'kikirazak1204@gmail.com';
  const coordPhone = process.env.COORDINATOR_WHATSAPP;

  if (fcmToken) {
    await envoyerNotificationPush(fcmToken, `Kanari — ${title}`, details.slice(0, 240), {
      type: 'AUTOMATION_ALERT',
    });
  }

  if (reservation) {
    await sendAdminNotificationEmail(adminEmail, reservation);
  }

  if (coordPhone) {
    try {
      await sendWhatsAppText(coordPhone, `🔔 *Kanari Service — ${title}*\n${details}`.trim());
    } catch (err) {
      console.error('[automationNotify] Erreur WhatsApp coordinateur:', err.message);
    }
  }
}

/**
 * À appeler UNIQUEMENT après ta validation humaine d'un partenaire
 */
async function sendPartnerGroupInvite(partner) {
  const serviceKey = String(partner.serviceType || '').toUpperCase();
  const groupLink = SERVICE_GROUP_LINKS[serviceKey];

  const text = groupLink
    ? `Bonjour ${partner.fullName || 'Partenaire'}, votre dossier Kanari Service est validé. Voici le lien de votre groupe métier : ${groupLink}`
    : `Bonjour ${partner.fullName || 'Partenaire'}, votre dossier Kanari Service est validé. La coordination vous ajoutera sous peu à votre groupe métier.`;

  if (partner.phone) {
    await sendWhatsAppText(partner.phone, text);
  }
}

module.exports = {
  sendWhatsAppText,
  notifyCoordinator,
  sendPartnerGroupInvite,
};