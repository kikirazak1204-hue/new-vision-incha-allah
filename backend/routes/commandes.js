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

// Définir les frais de livraison (mode Kanari "à définir")
router.patch('/:id/frais-livraison', authorize('admin', 'fournisseur'), commandeController.definirFraisLivraison);

// Validation de la remise avec le code à 6 chiffres
router.post('/:id/confirmer-livraison', authorize('fournisseur', 'admin', 'utilisateur'), commandeController.confirmerLivraison);

// Détails (contrôle de propriété / rôle dans le contrôleur)
router.get('/:id', commandeController.getById);

module.exports = router;