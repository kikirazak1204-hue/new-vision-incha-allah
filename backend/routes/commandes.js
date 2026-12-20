const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const commandeController = require('../controllers/CommandeController');

router.use(protect);

// Création depuis panier
router.post('/', authorize('utilisateur', 'admin'), commandeController.create);

// Ajout d'un article à une commande non réglée (avant /:id)
router.post('/ajouter-item', authorize('utilisateur', 'admin'), commandeController.ajouterProduitALaCommande);

// Commandes liées au fournisseur connecté (avant /:id)
router.get('/fournisseur', authorize('fournisseur', 'admin'), commandeController.getByFournisseur);

// Liste (filtrée selon le rôle dans le contrôleur)
router.get('/', commandeController.getAll);

// Détails (contrôle de propriété / rôle dans le contrôleur)
router.get('/:id', commandeController.getById);

module.exports = router;