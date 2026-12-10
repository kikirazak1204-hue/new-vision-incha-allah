const jwt = require('jsonwebtoken');
const { User } = require('../models');

function buildReqUser(user) {
  return {
    id: user.id,
    role: user.role,
    roleAdmin: user.roleAdmin || null,
    nom: user.nom,
    email: user.email,
    telephone: user.telephone,
    ville: user.ville,
    avatar: user.avatar,
    verified: user.verified,
  };
}

function isAdminUser(reqUser) {
  if (!reqUser) return false;
  if (String(reqUser.role || '').toLowerCase() === 'admin') return true;
  return Boolean(reqUser.roleAdmin);
}

// Middleware pour vérifier le token JWT
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res
      .status(401)
      .json({ success: false, message: 'Accès refusé : token manquant' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findByPk(decoded.id);

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: 'Utilisateur non trouvé' });
    }

    req.user = buildReqUser(user);
    next();
  } catch (error) {
    console.error('Erreur vérification token:', error);
    return res.status(401).json({
      success: false,
      message: 'Token invalide',
      error: error.message,
    });
  }
};

// Authentification optionnelle : remplit req.user si un token valide est présent
const optionalProtect = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer')) {
      const token = header.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findByPk(decoded.id);
      if (user) {
        req.user = buildReqUser(user);
      }
    }
  } catch (err) {
    // Token invalide ou expiré : on continue en visiteur
  }
  next();
};

// Middleware pour vérifier les rôles autorisés
const authorize = (...roles) => {
  const allowed = roles.map((r) => String(r).toLowerCase());
  return (req, res, next) => {
    if (!req.user) {
      return res
        .status(403)
        .json({ success: false, message: 'Accès interdit : rôle non autorisé' });
    }
    const currentRole = String(req.user.role || '').toLowerCase();
    if (!allowed.includes(currentRole) && !isAdminUser(req.user)) {
      return res
        .status(403)
        .json({ success: false, message: 'Accès interdit : rôle non autorisé' });
    }
    next();
  };
};

// Middleware admin-only (accepte role === 'admin' ou roleAdmin renseigné)
const adminOnly = (req, res, next) => {
  if (!isAdminUser(req.user)) {
    return res.status(403).json({
      success: false,
      message: 'Accès réservé à l’administration.',
    });
  }
  next();
};

module.exports = { protect, optionalProtect, authorize, adminOnly };