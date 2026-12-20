const { Produit, Fournisseur, Service, User } = require('../models');
const admin = require('../config/firebase-admin');

const INCLUDES_PRODUIT = [
    {
        model: Fournisseur,
        as: 'fournisseur',
        attributes: ['id', 'nomEntreprise', 'adresse'],
        include: [{ model: User, as: 'userFournisseur', attributes: ['email', 'telephone'] }]
    },
    { model: Service, as: 'produitService', attributes: ['id', 'nom', 'description'] }
];

const parserPrix = (val) => {
    if (typeof val === 'number') return val;
    const cleaned = String(val ?? '').replace(/\s+/g, '').replace(',', '.');
    return Number(cleaned);
};

const envoyerNotificationProduit = async (produit, fournisseur, imageUrl = '') => {
    try {
        const nomFournisseur = fournisseur?.nomEntreprise || 'Un prestataire';
        const urlValide = imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : '';

        await admin.messaging().send({
            notification: {
                title: `Nouveau produit : ${produit.nom}`,
                body: `${nomFournisseur} vient d'ajouter une nouveauté à sa boutique.`
            },
            data: {
                categorie: 'Boutique',
                produitId: String(produit.id),
                image: urlValide
            },
            topic: 'nouveaux_produits'
        });
    } catch (err) {
        console.warn('Notification Firebase ignorée :', err?.message || err);
    }
};

exports.getAll = async (req, res) => {
    try {
        const { Op } = require('sequelize');
        const { categorie, fournisseurId, serviceId, search } = req.query;
        const where = {};

        if (categorie) where.categorie = categorie;
        if (fournisseurId) where.fournisseurId = fournisseurId;
        if (serviceId) where.serviceId = serviceId;
        if (search) where.nom = { [Op.like]: `%${search}%` };

        const produits = await Produit.findAll({
            where,
            order: [['createdAt', 'DESC']],
            include: INCLUDES_PRODUIT
        });

        res.json({ success: true, count: produits.length, data: produits });
    } catch (error) {
        console.error('Erreur GET /api/produits:', error);
        res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
    }
};

exports.getByFournisseur = async (req, res) => {
    try {
        const fournisseur = await Fournisseur.findOne({ where: { userId: req.user.id } });
        if (!fournisseur) {
            return res.status(404).json({ success: false, message: 'Fournisseur introuvable' });
        }

        const produits = await Produit.findAll({
            where: { fournisseurId: fournisseur.id },
            include: [{ model: Service, as: 'produitService', attributes: ['id', 'nom', 'description'] }],
            order: [['createdAt', 'DESC']]
        });

        res.json({ success: true, count: produits.length, data: produits });
    } catch (error) {
        console.error('Erreur GET /api/produits/fournisseur:', error);
        res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
    }
};

exports.getById = async (req, res) => {
    try {
        const produit = await Produit.findByPk(req.params.id, { include: INCLUDES_PRODUIT });
        if (!produit) {
            return res.status(404).json({ success: false, message: 'Produit non trouvé' });
        }
        res.json({ success: true, data: produit });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
    }
};

exports.createWithUrls = async (req, res, urls = [], maxProduits = 500, quantiteValide = (q) => Math.max(0, Math.floor(Number(q) || 0))) => {
    try {
        const fournisseur = await Fournisseur.findOne({ where: { userId: req.user.id } });
        if (!fournisseur) {
            return res.status(400).json({ success: false, message: 'Profil fournisseur requis' });
        }

        const count = await Produit.count({ where: { fournisseurId: fournisseur.id } });
        if (count >= maxProduits) {
            return res.status(400).json({ success: false, message: `Limite de ${maxProduits} produits atteinte.` });
        }

        const { nom, description, prix, serviceId, categorie, quantite } = req.body;
        const prixNum = parserPrix(prix);

        if (!nom || !String(nom).trim() || !Number.isFinite(prixNum) || prixNum <= 0) {
            return res.status(400).json({ success: false, message: 'Nom et prix valide (> 0) sont obligatoires.' });
        }

        const produit = await Produit.create({
            fournisseurId: fournisseur.id,
            serviceId: serviceId || fournisseur.serviceId || null,
            nom: String(nom).trim(),
            description: description ?? null,
            prix: prixNum,
            categorie: categorie || null,
            quantite: quantiteValide(quantite),
            image: urls[0] || null,
            images: urls
        });

        envoyerNotificationProduit(produit, fournisseur, urls[0] || '');

        return res.status(201).json({ success: true, message: 'Produit créé avec succès', data: produit });
    } catch (error) {
        console.error('Erreur création produit:', error);
        return res.status(500).json({ success: false, message: 'Erreur création produit', error: error.message });
    }
};

exports.updateWithUrls = async (req, res, urls = null, quantiteValide = (q) => Math.max(0, Math.floor(Number(q) || 0))) => {
    try {
        const produit = await Produit.findByPk(req.params.id, {
            include: [{ model: Fournisseur, as: 'fournisseur' }]
        });
        if (!produit) {
            return res.status(404).json({ success: false, message: 'Produit non trouvé' });
        }

        const estProprietaire = produit.fournisseur && produit.fournisseur.userId === req.user.id;
        if (!estProprietaire && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Non autorisé' });
        }

        const updateData = {};
        for (const champ of ['nom', 'description', 'categorie', 'serviceId']) {
            if (req.body[champ] !== undefined) updateData[champ] = req.body[champ];
        }

        if (req.body.prix !== undefined) {
            const prixNum = parserPrix(req.body.prix);
            if (!Number.isFinite(prixNum) || prixNum <= 0) {
                return res.status(400).json({ success: false, message: 'Le prix doit être supérieur à zéro.' });
            }
            updateData.prix = prixNum;
        }

        if (req.body.quantite !== undefined) {
            updateData.quantite = quantiteValide(req.body.quantite);
        }

        if (Array.isArray(urls) && urls.length > 0) {
            updateData.images = urls;
            updateData.image = urls[0];
        }

        await produit.update(updateData);
        return res.json({ success: true, message: 'Produit mis à jour', data: produit });
    } catch (error) {
        console.error('Erreur mise à jour produit:', error);
        return res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
    }
};

exports.delete = async (req, res) => {
    try {
        const produit = await Produit.findByPk(req.params.id, {
            include: [{ model: Fournisseur, as: 'fournisseur' }]
        });
        if (!produit) {
            return res.status(404).json({ success: false, message: 'Produit non trouvé' });
        }

        const estProprietaire = produit.fournisseur && produit.fournisseur.userId === req.user.id;
        if (!estProprietaire && req.user.role !== 'admin') {
            return res.status(403).json({ success: false, message: 'Non autorisé' });
        }

        await produit.destroy();
        return res.json({ success: true, message: 'Produit supprimé' });
    } catch (error) {
        console.error('Erreur suppression produit:', error);
        return res.status(500).json({ success: false, message: 'Erreur serveur', error: error.message });
    }
};