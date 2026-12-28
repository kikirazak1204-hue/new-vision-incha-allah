const express = require('express');
const router = express.Router();

const { protect, adminOnly } = require('../middleware/auth');

const {
    getPaiementsClient,
    getAllPaiements,
    verifyPaiement,
    getAPayer,
    definirModeReservation,
    createMobileMoneyPaiement,
    payerParPortefeuille,
    updateStatutPaiement,
    getClientMissions,
    getPortefeuilleFournisseur
} = require('../controllers/paiementController');

// Clients / prestataires
router.post('/', protect, createMobileMoneyPaiement);
router.post('/mobile-money', protect, createMobileMoneyPaiement);
router.post('/payer-portefeuille', protect, payerParPortefeuille);

router.get('/historique', protect, getPaiementsClient);
router.get('/a-payer', protect, getAPayer);
router.post('/mode-reservation', protect, definirModeReservation);
router.get('/fournisseur/portefeuille', protect, getPortefeuilleFournisseur);
router.get('/client/missions', protect, getClientMissions);
router.get('/verify/:txId', protect, verifyPaiement);

// Admin
router.get('/admin/liste', protect, adminOnly, getAllPaiements);
router.put('/admin/:id/statut', protect, adminOnly, updateStatutPaiement);

module.exports = router;
