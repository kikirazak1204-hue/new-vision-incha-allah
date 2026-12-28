const { Fournisseur, User, Service, Produit, Facture, Commande } = require('../models');

const normaliserMethodePaiement = (val) => {
    if (!val || typeof val !== 'string') return null;
    const cleaned = val.trim().toLowerCase().replace(/\s+/g, '_');
    if (!cleaned) return null;
    if (cleaned === 'my_nita' || cleaned === 'mynita') return 'mynita';
    if (cleaned === 'z_cash' || cleaned === 'zcash') return 'z_cash';
    if (cleaned === 'nita') return 'nita';
    if (cleaned === 'amanata') return 'amanata';
    if (cleaned === 'airtel' || cleaned === 'airtel_money') return 'airtel_money';
    if (cleaned === 'moov' || cleaned === 'moov_money') return 'moov_money';
    if (cleaned === 'orange' || cleaned === 'orange_money') return 'orange_money';
    if (cleaned === 'cash' || cleaned === 'especes' || cleaned === 'espèces') return 'cash';
    return cleaned;
};

// ── Récupérer le fournisseur connecté ────────────────────
const getFournisseurConnecte = async (req, res) => {
    try {
        if (!req.user?.id) {
            return res.status(401).json({ success: false, message: 'Non authentifié.' });
        }

        // 1. Requête principale légère
        const fournisseur = await Fournisseur.findOne({
            where: { userId: req.user.id },
            include: [
                { model: Service, as: 'serviceFournisseur', required: false },
                { model: Produit, as: 'produitsFournisseur', required: false },
                {
                    model: User,
                    as: 'userFournisseur',
                    attributes: ['id', 'nom', 'prenom', 'ville', 'email', 'telephone', 'statut_compte'],
                    required: false
                }
            ]
        });

        if (!fournisseur) {
            return res.status(404).json({ success: false, message: 'Profil fournisseur introuvable.' });
        }

        // 2. Chargement séparé des factures pour ne jamais bloquer le dashboard
        let facturesFournisseur = [];
        try {
            facturesFournisseur = await Facture.findAll({
                where: { fournisseurId: fournisseur.id },
                include: [
                    {
                        model: Commande,
                        as: 'factureCommande',
                        required: false,
                        include: [
                            {
                                model: User,
                                as: 'clientCommande',
                                attributes: ['id', 'nom', 'prenom', 'telephone', 'ville'],
                                required: false
                            }
                        ]
                    }
                ]
            });
        } catch (factureErr) {
            console.error('⚠️ Factures fournisseur non chargées:', factureErr.message);
        }

        const data = fournisseur.toJSON ? fournisseur.toJSON() : { ...fournisseur };
        data.facturesFournisseur = facturesFournisseur;

        return res.status(200).json({ success: true, data });
    } catch (err) {
        console.error('❌ Erreur getFournisseurConnecte:', err.name, err.message, err.sql || '');
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

// ── Créer un fournisseur (inscription prestataire) ───────
const createFournisseur = async (req, res) => {
    try {
        const userId = req.user?.id || req.body.userId;
        const {
            serviceId, nomEntreprise, telephone, adresse, quartier, secteur,
            description, hasTransport, hasMateriel,
            anneesExperience, experience, saitLireEcrire, referenceClient, immatriculation,
            typeProfil, ville, pays, langues, methodePaiement, numeroPaiement, devisePaiement,
            serviceNames, branches, nif, rccm
        } = req.body;

        if (!userId) {
            return res.status(401).json({ success: false, message: 'Utilisateur non authentifié.' });
        }
        if (!serviceId || !nomEntreprise) {
            return res.status(400).json({
                success: false,
                message: 'Le service et le nom professionnel sont obligatoires.'
            });
        }

        const parsedServiceId = parseInt(serviceId, 10);
        if (Number.isNaN(parsedServiceId)) {
            return res.status(400).json({ success: false, message: 'Identifiant de service invalide.' });
        }

        const serviceExists = await Service.findByPk(parsedServiceId);
        if (!serviceExists) {
            return res.status(400).json({ success: false, message: 'Le service sélectionné est introuvable.' });
        }

        const exist = await Fournisseur.findOne({ where: { userId } });
        if (exist) {
            return res.status(409).json({ success: false, message: 'Vous avez déjà un profil prestataire.' });
        }

        let servicesTxt = '';
        try { servicesTxt = JSON.parse(serviceNames || '[]').join(', '); } catch { servicesTxt = ''; }

        let branchesTxt = '';
        try { branchesTxt = JSON.parse(branches || '[]').join(', '); } catch { branchesTxt = ''; }

        const methodeNormalisee = normaliserMethodePaiement(methodePaiement);
        const numeroNettoye = numeroPaiement && String(numeroPaiement).trim() !== ''
            ? String(numeroPaiement).trim()
            : null;
        const deviseNettoyee = devisePaiement && String(devisePaiement).trim() !== ''
            ? String(devisePaiement).trim().toUpperCase()
            : 'FCFA';

        const descriptionComplete = [
            description || '',
            typeProfil ? `Profil : ${typeProfil}` : '',
            servicesTxt ? `Services : ${servicesTxt}` : '',
            branchesTxt ? `Spécialités : ${branchesTxt}` : '',
            (ville || pays) ? `Lieu : ${[ville, pays].filter(Boolean).join(', ')}` : '',
            langues ? `Langues : ${langues}` : '',
            nif ? `NIF : ${nif}` : '',
            rccm ? `RCCM : ${rccm}` : '',
            methodeNormalisee
                ? `Paiement : ${methodeNormalisee} ${numeroNettoye || ''} (${deviseNettoyee})`
                : ''
        ].filter(Boolean).join('\n');

        const cniRecto = req.files?.cniRecto?.[0]?.filename || null;
        const cniVerso = req.files?.cniVerso?.[0]?.filename || null;
        const selfie = req.files?.selfie?.[0]?.filename || null;
        const diplome = req.files?.diplome?.[0]?.filename || null;
        const carteProf = req.files?.carteProf?.[0]?.filename || null;

        const fournisseur = await Fournisseur.create({
            userId,
            serviceId: parsedServiceId,
            nomEntreprise,
            adresse,
            quartier,
            secteur,
            telephone,
            description: descriptionComplete,
            methodePaiement: methodeNormalisee,
            numeroPaiement: numeroNettoye,
            devisePaiement: deviseNettoyee,
            hasTransport: hasTransport === 'true' || hasTransport === true,
            hasMateriel: hasMateriel === 'true' || hasMateriel === true,
            statut: 'EN_ATTENTE',
            cniRecto,
            cniVerso,
            selfie,
            diplome,
            carteProf,
            anneesExperience: anneesExperience || experience || null,
            saitLireEcrire: saitLireEcrire || null,
            referenceClient: referenceClient || null,
            immatriculation: immatriculation || null,
        });

        return res.status(201).json({
            success: true,
            message: 'Inscription reçue, en attente de validation.',
            data: fournisseur
        });
    } catch (err) {
        console.error('❌ Erreur createFournisseur:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Erreur serveur lors de la création du profil fournisseur.'
        });
    }
};

// ── Ajouter un produit ────────────────────────────────────
const ajouterProduit = async (req, res) => {
    try {
        const { nom, description, prix, stock } = req.body;
        const fournisseur = await Fournisseur.findOne({ where: { userId: req.user.id } });
        if (!fournisseur) {
            return res.status(404).json({ success: false, message: 'Fournisseur non trouvé.' });
        }
        const produit = await Produit.create({
            nom,
            description,
            prix: parseFloat(prix) || 0,
            stock: parseInt(stock, 10) || 0,
            fournisseurId: fournisseur.id
        });
        return res.status(201).json({ success: true, data: produit });
    } catch (err) {
        console.error('❌ Erreur ajouterProduit:', err.message);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

// ── Récupérer tous les fournisseurs ──────────────────────
const getAllFournisseurs = async (req, res) => {
    try {
        const fournisseurs = await Fournisseur.findAll({
            include: [
                {
                    model: User,
                    as: 'userFournisseur',
                    attributes: ['id', 'nom', 'prenom', 'email', 'telephone', 'ville', 'statut_compte']
                },
                { model: Service, as: 'serviceFournisseur' }
            ],
            order: [['id', 'DESC']]
        });
        return res.status(200).json({ success: true, count: fournisseurs.length, data: fournisseurs });
    } catch (err) {
        console.error('❌ Erreur getAllFournisseurs:', err.message);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

// ── Récupérer fournisseurs par service ───────────────────
const getFournisseursParService = async (req, res) => {
    try {
        const serviceId = parseInt(req.params.id, 10);
        if (Number.isNaN(serviceId)) {
            return res.status(400).json({ success: false, message: 'ID de service invalide.' });
        }
        const fournisseurs = await Fournisseur.findAll({
            where: {
                serviceId,
                statut: ['EN_ATTENTE', 'EN_EVALUATION', 'CONFORME']
            },
            attributes: [
                'id', 'nomEntreprise', 'adresse', 'quartier', 'secteur',
                'telephone', 'description',
                'methodePaiement', 'numeroPaiement', 'devisePaiement',
                'note', 'nombreAvis', 'statut', 'hasTransport', 'hasMateriel',
                'latitude', 'longitude', 'selfie'
            ],
            include: [
                {
                    model: Produit,
                    as: 'produitsFournisseur',
                    attributes: ['id', 'nom', 'description', 'prix', 'image']
                },
                {
                    model: User,
                    as: 'userFournisseur',
                    attributes: ['id', 'nom', 'telephone', 'ville']
                }
            ]
        });
        return res.status(200).json({ success: true, data: fournisseurs });
    } catch (err) {
        console.error('❌ Erreur getFournisseursParService:', err.message);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

// ── Récupérer produits par ID fournisseur ───────
const getProduitsByFournisseurId = async (req, res) => {
    try {
        const produits = await Produit.findAll({
            where: { fournisseurId: req.params.id }
        });
        return res.status(200).json({ success: true, data: produits });
    } catch (err) {
        console.error('❌ Erreur getProduitsByFournisseurId:', err.message);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

// ── Récupérer un fournisseur par ID ──
const getFournisseurById = async (req, res) => {
    try {
        const fournisseur = await Fournisseur.findByPk(req.params.id, {
            include: [
                {
                    model: User,
                    as: 'userFournisseur',
                    attributes: ['id', 'nom', 'prenom', 'email', 'telephone', 'ville', 'statut_compte']
                },
                { model: Service, as: 'serviceFournisseur' }
            ]
        });

        if (!fournisseur) {
            return res.status(404).json({ success: false, message: 'Fournisseur non trouvé.' });
        }

        return res.status(200).json({ success: true, data: fournisseur });
    } catch (err) {
        console.error('❌ Erreur getFournisseurById:', err.message);
        return res.status(500).json({ success: false, message: 'Erreur serveur.' });
    }
};

module.exports = {
    getFournisseurConnecte,
    createFournisseur,
    ajouterProduit,
    getAllFournisseurs,
    getFournisseursParService,
    getProduitsByFournisseurId,
    getFournisseurById
}; 