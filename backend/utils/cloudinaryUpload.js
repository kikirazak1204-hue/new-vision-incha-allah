const crypto = require('crypto');

const hasCloudinaryConfig = () =>
    Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    );

/**
 * Upload un buffer image vers Cloudinary (API REST signée).
 * @param {Buffer} buffer
 * @param {string} folder
 */
async function uploadBufferToCloudinary(buffer, folder = 'kanari-service/produits') {
    if (!hasCloudinaryConfig()) {
        throw new Error('Variables Cloudinary manquantes.');
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET.trim();
    const timestamp = Math.floor(Date.now() / 1000);

    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

    const formData = new FormData();
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    formData.append('file', blob, `upload_${timestamp}.jpg`);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);
    formData.append('folder', folder);

    const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
    const response = await fetch(endpoint, { method: 'POST', body: formData });
    const data = await response.json();

    if (!response.ok || !data.secure_url) {
        throw new Error(data.error?.message || 'Échec upload Cloudinary');
    }

    return {
        url: data.secure_url,
        publicId: data.public_id,
    };
}

module.exports = { hasCloudinaryConfig, uploadBufferToCloudinary };