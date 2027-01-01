const fs = require('fs');
const path = require('path');
const axios = require('axios');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'automation');

function ensureUploadDir() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * Télécharge un média WhatsApp Cloud API via son mediaId
 * Retourne le chemin relatif à enregistrer dans documentsUrls
 */
async function downloadWhatsAppMedia(mediaId, fallbackExt = 'jpg') {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token || !mediaId) return null;

  ensureUploadDir();

  // 1. Récupérer l'URL temporaire du média chez Meta
  const metaRes = await axios.get(`https://graph.facebook.com/v21.0/${mediaId}`, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15000,
  });

  const mediaUrl = metaRes.data?.url;
  const mimeType = metaRes.data?.mime_type || '';
  if (!mediaUrl) return null;

  let ext = fallbackExt;
  if (mimeType.includes('png')) ext = 'png';
  else if (mimeType.includes('webp')) ext = 'webp';
  else if (mimeType.includes('pdf')) ext = 'pdf';

  const fileName = `wa_${mediaId}_${Date.now()}.${ext}`;
  const filePath = path.join(UPLOAD_DIR, fileName);

  // 2. Télécharger le fichier binaire
  const fileRes = await axios.get(mediaUrl, {
    headers: { Authorization: `Bearer ${token}` },
    responseType: 'arraybuffer',
    timeout: 25000,
  });

  fs.writeFileSync(filePath, Buffer.from(fileRes.data));
  return `/uploads/automation/${fileName}`;
}

module.exports = { downloadWhatsAppMedia };