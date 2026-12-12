const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

let protect;
let adminOnly;
try {
  ({ protect, adminOnly } = require('../middleware/authMiddleware'));
} catch (e) {
  try {
    ({ protect, adminOnly } = require('../middlewares/authMiddleware'));
  } catch (e2) {
    const passThrough = (req, res, next) => next();
    protect = passThrough;
    adminOnly = passThrough;
  }
}

const {
  getFournisseurConnecte,
  createFournisseur,
  getAllFournisseurs,
  getFournisseurById,
  getProduitsByFournisseurId,
} = require('../controllers/fournisseurController');
const { Fournisseur, Service, User } = require('../models');

const uploadDir = path.join(__dirname, '..', 'uploads', 'fournisseurs');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .toLowerCase();
    cb(null, `${Date.now()}-${base}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      '.jpg',
      '.jpeg',
      '.png',
      '.webp',
      '.pdf',
      '.doc',
      '.docx',
    ];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Format de fichier non autorisé.'));
    }
  },
});

router.post(
  '/',
  protect,
  upload.fields([
    { name: 'cniRecto', maxCount: 1 },
    { name: 'cniVerso', maxCount: 1 },
    { name: 'selfie', maxCount: 1 },
    { name: 'diplome', maxCount: 1 },
    { name: 'photoVehicule', maxCount: 1 },
    { name: 'vehicule', maxCount: 1 },
    { name: 'justificatifVehicule', maxCount: 1 },
    { name: 'justificatifEntreprise', maxCount: 1 },
    { name: 'documentFiscal', maxCount: 1 },
    { name: 'catalogue', maxCount: 1 },
  ]),
  createFournisseur
);

router.get('/me', protect, getFournisseurConnecte);

router.get('/dispatch', protect, adminOnly, async (req, res) => {
  try {
    const partners = await Fournisseur.findAll({
      include: [
        {
          model: Service,
          as: 'serviceFournisseur',
          attributes: ['id', 'nom'],
        },
        {
          model: User,
          as: 'userFournisseur',
          attributes: ['id', 'nom', 'prenom', 'telephone', 'email', 'ville'],
        },
      ],
    });
    return res.status(200).json({ success: true, data: partners });
  } catch (error) {
    console.error('Erreur GET /api/fournisseurs/dispatch :', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur lors du chargement des partenaires.',
    });
  }
});

router.get('/:id/produits', getProduitsByFournisseurId);
router.get('/:id', getFournisseurById);

router.get('/', async (req, res) => {
  try {
    if (!getAllFournisseurs) {
      return res
        .status(501)
        .json({ success: false, message: 'getAllFournisseurs non implémenté' });
    }
    return await getAllFournisseurs(req, res);
  } catch (error) {
    console.error('Erreur GET /api/fournisseurs :', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la récupération des fournisseurs.',
    });
  }
});

module.exports = router;
