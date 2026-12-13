const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const commandeController = require('../controllers/CommandeController');

// 🛡️ Protection globale : toutes les routes nécessitent d'être connecté
router.use(protect);

// 📝 POST /api/commandes (Création depuis panier)
router.post('/', authorize('utilisateur', 'admin'), commandeController.create);

// 📦 POST /api/commandes/ajouter-item (avant /:id)
router.post('/ajouter-item', authorize('utilisateur', 'admin'), commandeController.ajouterProduitALaCommande);

// 🔍 GET /api/commandes/fournisseur (Commandes liées au fournisseur connecté — avant /:id)
router.get('/fournisseur', authorize('fournisseur', 'admin'), async (req, res, next) => {
    try {
        const handler =
            commandeController.getByFournisseur ||
            commandeController.getFournisseurCommandes ||
            commandeController.getCommandesFournisseur;

        if (typeof handler === 'function') {
            return await handler(req, res, next);
        }

        // Repli direct via Sequelize si aucune méthode dédiée n'existe dans CommandeController
        const { Commande, Fournisseur, CommandeProduit, Produit, User } = require('../models');
        const fournisseur = await Fournisseur.findOne({ where: { userId: req.user.id } });
        if (!fournisseur) {
            return res.status(404).json({ success: false, message: 'Profil fournisseur introuvable' });
        }

        const commandes = await Commande.findAll({
            where: { fournisseurId: fournisseur.id },
            include: [
                {
                    model: CommandeProduit,
                    as: 'itemsCommande',
                    include: [
                        {
                            model: Produit,
                            as: 'produitCommandeProduit',
                            include: [
                                {
                                    model: Fournisseur,
                                    as: 'fournisseur',
                                    attributes: ['id', 'nomEntreprise', 'telephone'],
                                },
                            ],
                        },
                    ],
                },
                {
                    model: User,
                    as: 'client',
                    attributes: ['id', 'nom', 'prenom', 'telephone', 'email'],
                },
            ],
            order: [['createdAt', 'DESC']],
        });

        return res.json({ success: true, data: commandes });
    } catch (error) {
        console.error('Erreur GET /api/commandes/fournisseur :', error);
        return res.status(500).json({
            success: false,
            message: 'Erreur serveur lors du chargement des commandes fournisseur',
            error: error.message,
        });
    }
});

// 🔍 GET /api/commandes (Liste)
router.get('/', commandeController.getAll);

// 🔍 GET /api/commandes/:id (Détails — toujours après les routes statiques)
router.get('/:id', commandeController.getById);

module.exports = router;