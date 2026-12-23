const express = require('express');
const router = express.Router();
const multer = require('multer');
const { protect, authorize } = require('../middleware/auth');
const produitController = require('../controllers/ProduitController');
const { hasCloudinaryConfig, uploadBufferToCloudinary } = require('../utils/cloudinaryUpload');

const MAX_PHOTOS = 4;
const MAX_PRODUITS = Number(process.env.PRODUITS_MAX_PAR_FOURNISSEUR) || 500;
const MAX_STOCK = 1000000;
const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: MAX_PHOTOS + 1 }
});

const recevoirPhotos = (req, res, next) => {
    upload.fields([
        { name: 'images', maxCount: MAX_PHOTOS },
        { name: 'image', maxCount: 1 }
    ])(req, res, (err) => {
        if (!err) return next();
        const messages = {
            LIMIT_UNEXPECTED_FILE: `${MAX_PHOTOS} photos maximum par produit.`,
            LIMIT_FILE_COUNT: `${MAX_PHOTOS} photos maximum par produit.`,
            LIMIT_FILE_SIZE: 'Chaque photo doit faire 10 Mo maximum.'
        };
        return res.status(400).json({ success: false, message: messages[err.code] || err.message });
    });
};

const photosRecues = (req) => [...(req.files?.images || []), ...(req.files?.image || [])];

const verifierPhotos = (fichiers) => {
    if (fichiers.length > MAX_PHOTOS) return `${MAX_PHOTOS} photos maximum par produit.`;
    if (fichiers.some((f) => !TYPES_IMAGE.includes(f.mimetype))) {
        return 'Seules les images JPEG, PNG ou WebP sont acceptées.';
    }
    return null;
};

const quantiteValide = (q) => Math.min(Math.max(Math.floor(Number(q) || 0), 0), MAX_STOCK);

const uploadSinglePhoto = async (file, folder = 'kanari-service/produits') => {
    if (!hasCloudinaryConfig()) {
        throw new Error('Configuration Cloudinary manquante sur le serveur.');
    }
    const uploaded = await uploadBufferToCloudinary(file.buffer, folder);
    return uploaded.url;
};

const envoyerPhotos = async (fichiers) => {
    if (!fichiers || !fichiers.length) return [];
    return Promise.all(fichiers.map((file) => uploadSinglePhoto(file, 'kanari-service/produits')));
};

// Routes publiques
router.get('/', produitController.getAll);

// Routes fournisseur
router.get('/fournisseur', protect, authorize('fournisseur'), produitController.getByFournisseur);

router.post('/', protect, authorize('fournisseur', 'admin'), recevoirPhotos, async (req, res) => {
    try {
        const fichiers = photosRecues(req);
        const erreurPhotos = verifierPhotos(fichiers);
        if (erreurPhotos) return res.status(400).json({ success: false, message: erreurPhotos });

        const urls = await envoyerPhotos(fichiers);
        return produitController.createWithUrls(req, res, urls, MAX_PRODUITS, quantiteValide);
    } catch (error) {
        console.error('Erreur POST /produits :', error);
        return res.status(500).json({ success: false, message: error.message || 'Erreur upload photos' });
    }
});

// Route publique par ID
router.get('/:id', produitController.getById);

// Mise à jour & suppression
router.put('/:id', protect, recevoirPhotos, async (req, res) => {
    try {
        const fichiers = photosRecues(req);
        let urls = null;
        if (fichiers.length) {
            const erreurPhotos = verifierPhotos(fichiers);
            if (erreurPhotos) return res.status(400).json({ success: false, message: erreurPhotos });
            urls = await envoyerPhotos(fichiers);
        }
        return produitController.updateWithUrls(req, res, urls, quantiteValide);
    } catch (error) {
        console.error('Erreur PUT /produits/:id :', error);
        return res.status(500).json({ success: false, message: error.message || 'Erreur upload photos' });
    }
});

router.delete('/:id', protect, produitController.delete);

module.exports = router;
