import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboardFournisseur, getProduitsFournisseur, deleteProduit, addProduit } from '../util/api';
import { useNotification } from '../context/NotificationContext.jsx';
import PortefeuilleFournisseur from '../components/paiements/PortefeuilleFournisseur';
import OngletCommandesFournisseur from '../components/paiements/OngletCommandesFournisseur';
import { STATUT, STATUT_FALLBACK, BADGE_PROFIL, STATUTS_TELEPHONE_VISIBLE } from '../constants/statuts';
import BonInterventionPrint from '../components/BonInterventionPrint';
import SuiviMissionLive from '../components/SuiviMissionLive';
import InboxPartenaireProduits from '../components/InboxPartenaireProduits';


const API = import.meta.env.VITE_API_URL;

// Hauteur de la PremiumNavbar (sticky top-0 dans App.jsx). Ajustez si besoin : 'top-16' = 4rem.
const NAV_TOP = 'top-16';
const NAV_H_CALC = 'md:h-[calc(100vh-4rem)]';

function StatutBadge({ statut }) {
    const s = STATUT[statut] || { ...STATUT_FALLBACK, label: statut || 'Inconnu' };
    return (
        <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wide border whitespace-nowrap ${s.bg} ${s.text} ${s.border} backdrop-blur-md shadow-sm transition-all`}>
            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
            {s.label}
        </span>
    );
}

function StatCard({ label, value, gradient, onClick }) {
    const Tag = onClick ? 'button' : 'div';
    return (
        <Tag onClick={onClick} className="relative overflow-hidden bg-white hover:bg-slate-50 p-6 rounded-2xl border border-slate-200 hover:border-amber-200 transition-all duration-300 group shadow-xl text-left w-full">
            <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${gradient} opacity-60 group-hover:opacity-100 transition-opacity`} />
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 group-hover:text-slate-600 transition-colors block mb-2">{label}</span>
            <p className="text-3xl font-extrabold tracking-tight text-[#061a3a]">{value ?? '—'}</p>
        </Tag>
    );
}

// ════════════════════════════════════════════════════════════════
// ➕ PIÈCES JOINTES DU CLIENT (photos, documents, vocal)
// Les fichiers sont enregistrés dans le champ JSON "services" de la réservation.
// ════════════════════════════════════════════════════════════════
const urlFichier = (p) => (!p ? '' : /^https?:\/\//.test(p) ? p : `${API}/${String(p).replace(/^\/+/, '')}`);

function lireServices(services) {
    if (!services) return {};
    if (typeof services === 'string') { try { return JSON.parse(services) || {}; } catch { return {}; } }
    return Array.isArray(services) ? {} : services;
}

function PiecesJointes({ services }) {
    const s = lireServices(services);
    const photos = Array.isArray(s.photos) ? s.photos.filter(Boolean) : [];
    const documents = Array.isArray(s.documents) ? s.documents.filter(Boolean) : [];
    const vocal = s.vocal || null;
    if (!photos.length && !documents.length && !vocal) return null;

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Pièces jointes du client</span>
            {vocal && (
                <div>
                    <p className="text-[11px] font-bold text-slate-500 mb-1">Message vocal</p>
                    <audio controls preload="none" src={urlFichier(vocal)} className="w-full h-10" />
                </div>
            )}
            {photos.length > 0 && (
                <div>
                    <p className="text-[11px] font-bold text-slate-500 mb-1">Photos ({photos.length})</p>
                    <div className="flex flex-wrap gap-2">
                        {photos.map((p, i) => (
                            <a key={`${p}-${i}`} href={urlFichier(p)} target="_blank" rel="noreferrer" className="block w-20 h-20 rounded-xl overflow-hidden border border-slate-200 hover:border-amber-400 transition">
                                <img src={urlFichier(p)} alt={`Photo ${i + 1}`} loading="lazy" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                            </a>
                        ))}
                    </div>
                </div>
            )}
            {documents.length > 0 && (
                <div>
                    <p className="text-[11px] font-bold text-slate-500 mb-1">Documents ({documents.length})</p>
                    <ul className="space-y-1">
                        {documents.map((d, i) => (
                            <li key={`${d}-${i}`}>
                                <a href={urlFichier(d)} target="_blank" rel="noreferrer" className="text-xs font-bold text-amber-700 hover:underline">Ouvrir le document {i + 1}</a>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

// ════════════════════════════════════════════════════════════════
// MODAL : BON D'INTERVENTION — POST /api/bons-intervention
// Après envoi réussi : proposition d'impression immédiate du bon transmis.
// ════════════════════════════════════════════════════════════════
function BonInterventionModal({ mission, onClose, token, onSuccess }) {
    const [description, setDescription] = useState('');
    const [montantMainOeuvre, setMontantMainOeuvre] = useState('');
    const [piecesOutils, setPiecesOutils] = useState('');
    const [montantPiecesOutils, setMontantPiecesOutils] = useState('');
    const [loading, setLoading] = useState(false);
    const [erreur, setErreur] = useState('');
    const [bonEnvoye, setBonEnvoye] = useState(null);
    const printRef = useRef(null);

    const totalFinal = Number(montantMainOeuvre || 0) + Number(montantPiecesOutils || 0);

    const soumettreBon = async (e) => {
        e.preventDefault();
        setErreur('');

        if (!description.trim() || !montantMainOeuvre) {
            setErreur("Veuillez remplir la description et le montant de la main-d'œuvre.");
            return;
        }
        if (isNaN(Number(montantMainOeuvre)) || Number(montantMainOeuvre) <= 0) {
            setErreur("Le montant de main-d'œuvre doit être un nombre supérieur à 0.");
            return;
        }

        setLoading(true);
        try {
            const response = await fetch(`${API}/api/bons-intervention`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    reservationId: mission.id,
                    descriptionTravail: description.trim(),
                    montantMainOeuvre: Number(montantMainOeuvre),
                    piecesOutils: piecesOutils.trim() || null,
                    montantPiecesOutils: Number(montantPiecesOutils || 0),
                })
            }).then(r => r.json());

            if (response.success) {
                onSuccess(mission.id, 'TERMINEE');
                setBonEnvoye({
                    descriptionTravail: description.trim(),
                    montantMainOeuvre: Number(montantMainOeuvre),
                    piecesOutils: piecesOutils.trim() || null,
                    montantPiecesOutils: Number(montantPiecesOutils || 0),
                    createdAt: new Date().toISOString(),
                });
            } else {
                setErreur(response.message || 'Erreur lors de la validation.');
            }
        } catch (err) {
            console.error(err);
            setErreur('Erreur réseau ou serveur lors de la transmission.');
        } finally {
            setLoading(false);
        }
    };

    const imprimer = () => window.print();

    // Écran de confirmation + impression après envoi réussi
    if (bonEnvoye) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md print:bg-white">
                <div className="w-full max-w-lg bg-white border border-emerald-500/30 rounded-3xl shadow-2xl p-6 space-y-5 text-center print:hidden">
                    <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 border-2 border-emerald-500/30" />
                    <div>
                        <h3 className="text-lg font-black text-[#061a3a]">Bon transmis avec succès</h3>
                        <p className="text-sm text-slate-500 mt-1">Le client va recevoir une notification pour valider la prestation.</p>
                    </div>
                    <div className="flex gap-3 pt-2">
                        <button onClick={imprimer} className="flex-1 py-3 bg-slate-50 hover:bg-slate-100 text-[#061a3a] font-bold rounded-xl text-xs transition-all">
                            Imprimer le bon
                        </button>
                        <button onClick={onClose} className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 text-slate-950 font-black rounded-xl text-xs shadow-lg transition-all">
                            Fermer
                        </button>
                    </div>
                </div>

                <BonInterventionPrint
                    ref={printRef}
                    type="bon"
                    numero={`BI-${mission.id}`}
                    mission={mission}
                    client={mission.client}
                    prestataire={mission.prestataire}
                    description={bonEnvoye.descriptionTravail}
                    dateDocument={bonEnvoye.createdAt}
                    lignes={[
                        { label: "Main d'œuvre", montant: bonEnvoye.montantMainOeuvre },
                        { label: bonEnvoye.piecesOutils || 'Pièces / matériel', montant: bonEnvoye.montantPiecesOutils },
                    ]}
                />
            </div>
        );
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="w-full max-w-lg bg-white border border-amber-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col p-6 space-y-4 text-[#061a3a]">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <h3 className="text-lg font-black text-[#061a3a] flex items-center gap-2">Rapport & Bon d'Intervention</h3>
                    <button onClick={onClose} className="text-slate-500 hover:text-[#061a3a] transition-colors text-lg font-bold">×</button>
                </div>

                {erreur && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-3 text-red-700 text-xs font-semibold text-center">
                        {erreur}
                    </div>
                )}

                <form onSubmit={soumettreBon} className="space-y-4 text-left">
                    <div>
                        <label className="block text-xs font-bold text-amber-600 uppercase tracking-wider mb-1.5">Description des travaux effectués *</label>
                        <textarea
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            placeholder="Détaillez précisément ce que vous avez réparé ou accompli..."
                            rows="4"
                            className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] w-full bg-white border border-slate-200 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none resize-none transition-all shadow-inner"
                            required
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-amber-600 uppercase tracking-wider mb-1.5">Matériaux / Pièces utilisés (Optionnel)</label>
                        <input
                            type="text"
                            value={piecesOutils}
                            onChange={e => setPiecesOutils(e.target.value)}
                            placeholder="Ex: Joint silicone, Câble 2m, Robinetterie"
                            className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] w-full bg-white border border-slate-200 focus:border-amber-400 rounded-xl px-4 py-3 text-sm outline-none transition-all shadow-inner"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-amber-600 uppercase tracking-wider mb-1.5">Coût Main d'œuvre (FCFA) *</label>
                            <input
                                type="number"
                                value={montantMainOeuvre}
                                onChange={e => setMontantMainOeuvre(e.target.value)}
                                placeholder="Ex: 15000"
                                className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] w-full bg-white border border-slate-200 focus:border-amber-400 rounded-xl px-4 py-3 text-sm font-bold outline-none transition-all shadow-inner"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-amber-600 uppercase tracking-wider mb-1.5">Coût des Pièces (FCFA)</label>
                            <input
                                type="number"
                                value={montantPiecesOutils}
                                onChange={e => setMontantPiecesOutils(e.target.value)}
                                placeholder="Ex: 5000 (Laisser vide si 0)"
                                className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] w-full bg-white border border-slate-200 focus:border-amber-400 rounded-xl px-4 py-3 text-sm font-bold outline-none transition-all shadow-inner"
                            />
                        </div>
                    </div>

                    <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex justify-between items-center text-sm">
                        <span className="font-bold text-emerald-700">Total Facturé au Client :</span>
                        <span className="font-black text-emerald-700 text-base">{totalFinal.toLocaleString('fr-FR')} FCFA</span>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed">
                        Ce bon sera envoyé au client pour validation. Une fois validé, le compte à rebours de 48h pour le dépôt de votre commission démarre automatiquement.
                    </p>

                    <div className="pt-2 flex gap-3">
                        <button type="button" onClick={onClose} className="flex-1 py-3 bg-slate-50 hover:bg-slate-100 text-[#061a3a] font-bold rounded-xl text-sm transition-all">Annuler</button>
                        <button type="submit" disabled={loading} className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-xl text-sm shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.99] disabled:opacity-50">
                            {loading ? 'Transmission...' : 'Envoyer le Bon'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ════════════════════════════════════════════════════════════════
// PRODUITS : photos (4 max), stock, affichage
// ════════════════════════════════════════════════════════════════
const MAX_PHOTOS = 4;
const STOCK_MAX = 1000000;
const urlImage = (src) => (!src ? '' : /^https?:\/\//.test(src) ? src : `${API}/uploads/${src}`);
const imagesDuProduit = (p) => {
    const liste = Array.isArray(p?.images) && p.images.length ? p.images : (p?.image ? [p.image] : []);
    return liste.map(urlImage);
};
const formatNombre = (n) => Number(n || 0).toLocaleString('fr-FR');

// Réduit une photo (1600 px max, JPEG) pour un envoi rapide, même avec une connexion lente
function reduirePhoto(fichier) {
    return new Promise((resolve) => {
        const lecteur = new FileReader();
        lecteur.onerror = () => resolve(fichier);
        lecteur.onload = () => {
            const img = new Image();
            img.onerror = () => resolve(fichier);
            img.onload = () => {
                const ratio = Math.min(1, 1600 / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * ratio);
                canvas.height = Math.round(img.height * ratio);
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (!blob || blob.size >= fichier.size) return resolve(fichier);
                    resolve(new File([blob], fichier.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }));
                }, 'image/jpeg', 0.86);
            };
            img.src = lecteur.result;
        };
        lecteur.readAsDataURL(fichier);
    });
}

const IconePhoto = (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" />
    </svg>
);
const IconeFermer = (props) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...props}><path d="M6 6l12 12M18 6L6 18" /></svg>
);

const CHAMP = 'w-full bg-white text-[#061a3a] placeholder:text-slate-400 px-4 py-3 rounded-xl border border-slate-200 outline-none transition focus:border-amber-400 focus:ring-4 focus:ring-amber-100';
const ETIQUETTE = 'block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-2';

// ════════════════════════════════════════════════════════════════
// MODAL : AJOUTER UN PRODUIT
// ════════════════════════════════════════════════════════════════
function AjouterProduitModal({ onClose, onSuccess }) {
    const { showNotification } = useNotification();
    const [nom, setNom] = useState('');
    const [prix, setPrix] = useState('');
    const [categorie, setCategorie] = useState('');
    const [quantite, setQuantite] = useState('');
    const [description, setDescription] = useState('');
    const [photos, setPhotos] = useState([]); // [{ id, fichier, apercu }] — la première est la photo principale
    const [survol, setSurvol] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const inputRef = useRef(null);

    useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.apercu)), []); // eslint-disable-line react-hooks/exhaustive-deps

    const ajouterFichiers = async (liste) => {
        setError('');
        const fichiers = Array.from(liste || []);
        if (!fichiers.length) return;
        const place = MAX_PHOTOS - photos.length;
        if (place <= 0) { setError(`${MAX_PHOTOS} photos maximum par produit.`); return; }
        if (fichiers.length > place) setError(`Seules ${place} photo(s) supplémentaire(s) sont possibles : ${MAX_PHOTOS} photos maximum.`);

        const valides = [];
        for (const f of fichiers.slice(0, place)) {
            if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setError('Seules les images JPEG, PNG ou WebP sont acceptées.'); continue; }
            if (f.size > 25 * 1024 * 1024) { setError('Une photo dépasse 25 Mo : choisissez une image plus légère.'); continue; }
            const reduite = await reduirePhoto(f);
            valides.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, fichier: reduite, apercu: URL.createObjectURL(reduite) });
        }
        if (valides.length) setPhotos((prev) => [...prev, ...valides].slice(0, MAX_PHOTOS));
    };

    const retirer = (id) => setPhotos((prev) => {
        const cible = prev.find((p) => p.id === id);
        if (cible) URL.revokeObjectURL(cible.apercu);
        return prev.filter((p) => p.id !== id);
    });
    const rendrePrincipale = (id) => setPhotos((prev) => {
        const cible = prev.find((p) => p.id === id);
        return cible ? [cible, ...prev.filter((p) => p.id !== id)] : prev;
    });

    const changerStock = (valeur) => {
        const n = Math.min(STOCK_MAX, Math.max(0, Math.floor(Number(String(valeur).replace(/\D/g, '')) || 0)));
        setQuantite(valeur === '' ? '' : String(n));
    };
    const ajouterStock = (n) => setQuantite(String(Math.min(STOCK_MAX, (Number(quantite) || 0) + n)));

    const soumettre = async (e) => {
        e.preventDefault();
        setError('');
        if (!nom.trim()) { setError('Le nom du produit est obligatoire.'); return; }
        if (!(Number(prix) > 0)) { setError('Indiquez un prix supérieur à zéro.'); return; }
        setLoading(true);
        try {
            const fd = new FormData();
            fd.append('nom', nom.trim());
            fd.append('prix', prix);
            fd.append('categorie', categorie.trim());
            fd.append('quantite', quantite || 0);
            fd.append('description', description.trim());
            photos.forEach((p) => fd.append('images', p.fichier));

            const res = await addProduit(fd);
            if (res && res.success !== false) {
                onSuccess(res.data || { id: Date.now(), nom: nom.trim(), prix, categorie: categorie.trim(), quantite });
                showNotification({ title: 'Produit ajouté', body: `L'article "${nom.trim()}" a bien été ajouté à votre boutique.`, categorie: 'Boutique' });
                onClose();
            } else {
                setError(res?.message || "Échec de l'ajout du produit.");
            }
        } catch (err) {
            console.error(err);
            setError(err?.message || 'Erreur réseau. Veuillez réessayer.');
        } finally {
            setLoading(false);
        }
    };

    const emplacementsVides = Math.max(0, MAX_PHOTOS - photos.length);

    return (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-md overflow-y-auto">
            <div className="w-full max-w-2xl bg-white rounded-[28px] shadow-2xl shadow-slate-950/30 border border-slate-200 overflow-hidden my-auto">

                <div className="relative px-7 pt-7 pb-6 bg-gradient-to-br from-[#061a3a] to-[#0b2a57] text-white">
                    <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />
                    <button onClick={onClose} aria-label="Fermer" className="absolute top-5 right-5 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition">
                        <IconeFermer className="w-4 h-4" />
                    </button>
                    <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">Catalogue</p>
                    <h3 className="text-2xl font-black tracking-tight mt-1">Nouveau produit</h3>
                    <p className="text-sm text-slate-300 mt-1">Présentez votre article avec jusqu'à {MAX_PHOTOS} photos.</p>
                </div>

                <form onSubmit={soumettre} className="p-7 space-y-6">
                    {error && (
                        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-700 text-xs font-semibold">{error}</div>
                    )}

                    {/* Photos */}
                    <div>
                        <div className="flex items-end justify-between mb-2">
                            <span className={ETIQUETTE + ' !mb-0'}>Photos</span>
                            <span className="text-xs font-semibold text-slate-500">{photos.length} / {MAX_PHOTOS}</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {photos.map((p, i) => (
                                <div key={p.id} className={`group relative aspect-square rounded-2xl overflow-hidden border ${i === 0 ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200'}`}>
                                    <img src={p.apercu} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                                    {i === 0 && <span className="absolute top-2 left-2 text-[10px] font-black uppercase tracking-wider bg-amber-400 text-[#061a3a] px-2 py-0.5 rounded-full">Principale</span>}
                                    <button type="button" onClick={() => retirer(p.id)} aria-label="Retirer la photo"
                                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/70 hover:bg-red-600 text-white flex items-center justify-center transition">
                                        <IconeFermer className="w-3.5 h-3.5" />
                                    </button>
                                    {i !== 0 && (
                                        <button type="button" onClick={() => rendrePrincipale(p.id)}
                                            className="absolute inset-x-0 bottom-0 py-1.5 text-[11px] font-bold text-white bg-slate-950/70 opacity-0 group-hover:opacity-100 focus:opacity-100 transition">
                                            Définir comme principale
                                        </button>
                                    )}
                                </div>
                            ))}
                            {emplacementsVides > 0 && (
                                <button type="button" onClick={() => inputRef.current?.click()}
                                    onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
                                    onDragLeave={() => setSurvol(false)}
                                    onDrop={(e) => { e.preventDefault(); setSurvol(false); ajouterFichiers(e.dataTransfer.files); }}
                                    className={`aspect-square rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center px-2 transition ${survol ? 'border-amber-400 bg-amber-50' : 'border-slate-300 hover:border-amber-400 hover:bg-amber-50/50 bg-slate-50'}`}>
                                    <IconePhoto className="w-7 h-7 text-slate-400" />
                                    <span className="text-[11px] font-bold text-slate-600 leading-tight">Ajouter<br />une photo</span>
                                </button>
                            )}
                            {/* emplacements restants, purement visuels */}
                            {Array.from({ length: Math.max(0, emplacementsVides - 1) }).map((_, i) => (
                                <div key={`vide-${i}`} className="aspect-square rounded-2xl border border-dashed border-slate-200 bg-slate-50/60" />
                            ))}
                        </div>
                        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
                            onChange={(e) => { ajouterFichiers(e.target.files); e.target.value = ''; }} />
                        <p className="text-[11px] text-slate-500 mt-2">La première photo sert de vitrine. Les images sont allégées automatiquement avant l'envoi.</p>
                    </div>

                    {/* Informations */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-2">
                            <label className={ETIQUETTE}>Nom du produit *</label>
                            <input type="text" maxLength={150} placeholder="Ex : Robinet mitigeur chromé" value={nom} onChange={(e) => setNom(e.target.value)} className={CHAMP} />
                        </div>
                        <div>
                            <label className={ETIQUETTE}>Prix *</label>
                            <div className="relative">
                                <input type="number" inputMode="numeric" min="1" placeholder="0" value={prix} onChange={(e) => setPrix(e.target.value)} className={CHAMP + ' pr-16'} />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">FCFA</span>
                            </div>
                        </div>
                        <div>
                            <label className={ETIQUETTE}>Catégorie</label>
                            <input type="text" list="categories-produit" placeholder="Ex : Plomberie" value={categorie} onChange={(e) => setCategorie(e.target.value)} className={CHAMP} />
                            <datalist id="categories-produit">
                                {['Plomberie', 'Électricité', 'Peinture', 'Outillage', 'Quincaillerie', 'Climatisation', 'Sanitaire', 'Éclairage'].map((c) => <option key={c} value={c} />)}
                            </datalist>
                        </div>
                        <div className="sm:col-span-2">
                            <label className={ETIQUETTE}>Quantité en stock</label>
                            <div className="flex flex-col sm:flex-row gap-3">
                                <input type="text" inputMode="numeric" placeholder="0" value={quantite === '' ? '' : formatNombre(quantite)}
                                    onChange={(e) => changerStock(e.target.value)} className={CHAMP + ' sm:max-w-[220px] font-mono font-bold'} />
                                <div className="flex flex-wrap gap-2">
                                    {[10, 100, 1000, 10000].map((n) => (
                                        <button key={n} type="button" onClick={() => ajouterStock(n)}
                                            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-bold text-slate-700 transition">
                                            + {formatNombre(n)}
                                        </button>
                                    ))}
                                    {quantite !== '' && (
                                        <button type="button" onClick={() => setQuantite('')} className="px-3 py-2 text-xs font-bold text-slate-500 hover:text-red-600 transition">Remettre à zéro</button>
                                    )}
                                </div>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-2">Jusqu'à {formatNombre(STOCK_MAX)} unités par produit.</p>
                        </div>
                        <div className="sm:col-span-2">
                            <label className={ETIQUETTE}>Description</label>
                            <textarea rows="4" placeholder="Matière, dimensions, garantie, conseils d'utilisation..." value={description} onChange={(e) => setDescription(e.target.value)} className={CHAMP + ' resize-none'} />
                        </div>
                    </div>

                    <div className="flex items-start gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                        <span className="mt-1 w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                        <p className="text-[11px] text-slate-600 leading-relaxed">Une commission Kanari de 3 % est prélevée sur chaque vente. Vous recevez le reste dans votre portefeuille dès que le paiement est validé.</p>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row gap-3">
                        <button type="button" onClick={onClose} className="sm:w-40 py-3.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50 transition">Annuler</button>
                        <button type="submit" disabled={loading}
                            className="flex-1 py-3.5 bg-gradient-to-r from-[#061a3a] to-[#0b2a57] text-white rounded-xl text-sm font-black tracking-wide shadow-lg shadow-slate-900/20 hover:shadow-xl transition disabled:opacity-50 active:scale-[0.99]">
                            {loading ? 'Envoi des photos et enregistrement...' : 'Ajouter au catalogue'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ════════════════════════════════════════════════════════════════
// CARTE PRODUIT : galerie + stock
// ════════════════════════════════════════════════════════════════
function CarteProduit({ produit: p, onSupprimer }) {
    const images = imagesDuProduit(p);
    const [actuelle, setActuelle] = useState(0);
    const stock = Number(p.quantite) || 0;
    const niveau = stock === 0 ? { texte: 'Rupture de stock', classe: 'bg-red-50 text-red-700 border-red-200' }
        : stock <= 5 ? { texte: `Stock faible : ${formatNombre(stock)}`, classe: 'bg-amber-50 text-amber-700 border-amber-200' }
        : { texte: `En stock : ${formatNombre(stock)}`, classe: 'bg-emerald-50 text-emerald-700 border-emerald-200' };

    return (
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden flex flex-col shadow-xl shadow-slate-200/60 hover:shadow-2xl transition-shadow">
            <div className="relative w-full h-48 bg-slate-100 overflow-hidden">
                {images.length > 0 ? (
                    <img key={images[actuelle]} src={images[actuelle]} alt={p.nom} className="w-full h-full object-cover"
                        onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300"><IconePhoto className="w-12 h-12" /></div>
                )}
                {images.length > 1 && (
                    <span className="absolute top-3 right-3 text-[10px] font-bold bg-slate-950/70 text-white px-2.5 py-1 rounded-full">{actuelle + 1} / {images.length}</span>
                )}
            </div>
            {images.length > 1 && (
                <div className="flex gap-2 px-4 pt-3">
                    {images.map((src, i) => (
                        <button key={src + i} type="button" onClick={() => setActuelle(i)} aria-label={`Photo ${i + 1}`}
                            className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition ${i === actuelle ? 'border-amber-400' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                            <img src={src} alt="" className="w-full h-full object-cover" />
                        </button>
                    ))}
                </div>
            )}
            <div className="p-5 flex flex-col justify-between gap-4 flex-1">
                <div>
                    {p.categorie && <p className="text-[10px] text-slate-500 uppercase font-bold tracking-[0.14em]">{p.categorie}</p>}
                    <h4 className="font-extrabold text-base text-[#061a3a] mt-1 leading-snug">{p.nom}</h4>
                    <p className="text-lg text-[#061a3a] font-black mt-1.5">{formatNombre(p.prix)} <span className="text-xs font-bold text-amber-600">FCFA</span></p>
                    <span className={`inline-block mt-3 text-[11px] font-bold px-2.5 py-1 rounded-full border ${niveau.classe}`}>{niveau.texte}</span>
                </div>
                <button onClick={onSupprimer} className="w-full py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-bold transition">Supprimer l'article</button>
            </div>
        </div>
    );
}

// ════════════════════════════════════════════════════════════════
// MODAL : MESSAGERIE CLIENT
// ════════════════════════════════════════════════════════════════
function ChatModal({ mission, userId, onClose }) {
    const [messages, setMessages] = useState([]);
    const [texte, setTexte] = useState('');
    const [init, setInit] = useState(true);
    const [sending, setSending] = useState(false);
    const bottomRef = useRef(null);
    const token = localStorage.getItem('token');

    const charger = async () => {
        try {
            const r = await fetch(`${API}/api/messages/${mission.id}`, { headers: { Authorization: `Bearer ${token}` } });
            const d = await r.json();
            if (d.success) setMessages(d.data || []);
        } catch { } finally { setInit(false); }
    };

    useEffect(() => { charger(); const t = setInterval(charger, 5000); return () => clearInterval(t); }, [mission.id]);
    useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

    const envoyer = async () => {
        if (!texte.trim() || sending) return;
        setSending(true);
        try {
            const r = await fetch(`${API}/api/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ reservationId: mission.id, contenu: texte.trim() })
            });
            const d = await r.json();
            if (d.success) { setMessages(p => [...p, d.data]); setTexte(''); }
        } catch { } finally { setSending(false); }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="w-full max-w-lg bg-white border border-amber-200 rounded-3xl shadow-2xl flex flex-col overflow-hidden h-[550px]">
                <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-amber-400 flex items-center justify-center font-bold text-[#061a3a] shadow-md shadow-amber-400/20">
                            {mission.client?.nom?.[0]?.toUpperCase() || 'C'}
                        </div>
                        <div>
                            <p className="font-bold text-[#061a3a] text-sm">{mission.client?.nom || mission.clientNom || 'Client'}</p>
                            <p className="text-amber-600/80 text-xs font-medium">Mission #{mission.id}</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-white/[0.1] flex items-center justify-center text-slate-500 hover:text-[#061a3a] transition-colors text-sm">×</button>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
                    {init ? (
                        <div className="flex justify-center items-center h-full"><p className="text-slate-500 text-sm animate-pulse">Chargement de la conversation...</p></div>
                    ) : messages.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-slate-500 space-y-2"><p className="text-sm font-medium">Aucun message. Lancez la discussion !</p></div>
                    ) : (
                        messages.map(msg => {
                            const moi = msg.senderId === userId;
                            return (
                                <div key={msg.id} className={`flex ${moi ? 'justify-end' : 'justify-start'}`}>
                                    <div className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm ${moi ? 'bg-[#061a3a] text-white rounded-br-xs font-medium' : 'bg-slate-100 border border-slate-200 text-[#334155] rounded-bl-xs'}`}>
                                        <p>{msg.contenu}</p>
                                        <p className={`text-[10px] mt-1 text-right ${moi ? 'text-amber-600/70' : 'text-slate-500'}`}>
                                            {new Date(msg.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                    </div>
                                </div>
                            );
                        })
                    )}
                    <div ref={bottomRef} />
                </div>

                <div className="p-4 bg-white border-t border-slate-200 flex gap-2.5">
                    <input
                        value={texte}
                        onChange={e => setTexte(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && envoyer()}
                        placeholder="Écrivez votre message ici..."
                        className="flex-1 bg-white border border-slate-200 focus:border-amber-400 rounded-2xl px-4 py-3 text-sm outline-none transition-all shadow-inner"
                    />
                    <button
                        onClick={envoyer}
                        disabled={!texte.trim() || sending}
                        className={`px-5 rounded-2xl text-sm font-bold flex items-center justify-center transition-all ${texte.trim() ? 'bg-[#061a3a] hover:bg-[#0b2a57] text-white shadow-lg shadow-purple-500/25 active:scale-95' : 'bg-slate-50 text-slate-600 cursor-not-allowed'}`}>
                        {sending ? '...' : 'Envoyer'}
                    </button>
                </div>
            </div>
        </div>
    );
}

// ════════════════════════════════════════════════════════════════
// ONGLET : AO & DEVIS — avec impression du devis accepté
// ════════════════════════════════════════════════════════════════
function OngletDevis({ token }) {
    const [reservations, setReservations] = useState([]);
    const [mesDevis, setMesDevis] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeSubTab, setActiveSubTab] = useState('disponibles');
    const [montant, setMontant] = useState({});
    const [description, setDescription] = useState({});
    const [sending, setSending] = useState(null);
    const [photos, setPhotos] = useState({});
    const [uploadLoading, setUploadLoading] = useState(null);
    const [devisAImprimer, setDevisAImprimer] = useState(null);
    const printRef = useRef(null);

    const charger = async () => {
        try {
            const [r1, r2] = await Promise.all([
                fetch(`${API}/api/reservations/disponibles`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
                fetch(`${API}/api/devis/mes-devis`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
            ]);
            if (r1.success) setReservations(r1.data || []);
            if (r2.success) setMesDevis(r2.data || []);
        } catch (err) { console.error(err); }
        finally { setLoading(false); }
    };

    useEffect(() => { charger(); }, []);

    // Impression déclenchée après mise à jour du devis à imprimer (le DOM doit être prêt)
    useEffect(() => {
        if (devisAImprimer) {
            const t = setTimeout(() => window.print(), 150);
            return () => clearTimeout(t);
        }
    }, [devisAImprimer]);

    const envoyerDevis = async (reservationId) => {
        if (!montant[reservationId]) { alert('Entrez un montant'); return; }
        setSending(reservationId);
        try {
            const r = await fetch(`${API}/api/devis`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({ reservationId, montant: montant[reservationId], description: description[reservationId] || '' })
            }).then(r => r.json());
            if (r.success) { alert('Devis envoyé !'); charger(); }
            else alert(r.message || 'Erreur');
        } catch { alert('Erreur serveur'); }
        finally { setSending(null); }
    };

    const envoyerPhotos = async (missionId, type) => {
        const file = photos[`${missionId}_${type}`];
        if (!file) { alert('Choisissez une photo'); return; }
        setUploadLoading(`${missionId}_${type}`);
        const fd = new FormData();
        fd.append(type, file);
        try {
            const r = await fetch(`${API}/api/missions/${missionId}/photos`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd }).then(r => r.json());
            if (r.success) alert('Photo envoyée !');
            else alert(r.message || 'Erreur');
        } catch { alert('Erreur'); }
        finally { setUploadLoading(null); }
    };

    if (loading) return (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-slate-500 text-sm animate-pulse">Recherche des opportunités...</p>
        </div>
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-2 rounded-2xl border border-slate-200 print:hidden">
                <div className="flex gap-1 p-1 bg-slate-50 rounded-xl border border-slate-200">
                    {[['disponibles', 'Demandes disponibles'], ['mesdevis', 'Mes devis envoyés']].map(([id, label]) => (
                        <button key={id} onClick={() => setActiveSubTab(id)} className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${activeSubTab === id ? 'bg-[#061a3a] text-white shadow-md' : 'text-slate-500 hover:text-[#061a3a] hover:bg-white'}`}>
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {activeSubTab === 'disponibles' && (
                <div className="space-y-4 print:hidden">
                    {reservations.length === 0 ? (
                        <div className="text-center py-16 bg-white border border-slate-200 rounded-3xl text-slate-500 space-y-3">
                            <p className="text-sm font-medium">Aucune nouvelle demande d'intervention dans votre secteur.</p>
                        </div>
                    ) : reservations.map(res => {
                        const dejaEnvoye = mesDevis.some(d => d.reservationDevis?.id === res.id);
                        return (
                            <div key={res.id} className="bg-white hover:bg-slate-50 border border-slate-200 hover:border-amber-200 rounded-3xl p-6 space-y-5 transition-all shadow-xl relative overflow-hidden group text-left">
                                <div className="absolute top-0 left-0 bottom-0 w-1 bg-purple-500 opacity-50 group-hover:opacity-100 transition-opacity" />
                                <div className="flex justify-between items-start flex-wrap gap-3 pl-2">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Demande #{res.id}</span>
                                            <span className="text-slate-600">•</span>
                                            <span className="text-xs text-slate-500">{res.serviceNom}</span>
                                        </div>
                                        <h3 className="font-extrabold text-xl text-[#061a3a] mt-1">{res.clientNom || 'Client anonyme'}</h3>
                                    </div>
                                    <StatutBadge statut={res.statut} />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {[
                                        ['Lieu', res.adresseIntervention || res.adresse],
                                        ['Date ciblée', res.dateSouhaitee ? new Date(res.dateSouhaitee).toLocaleDateString('fr-FR') : 'Dès que possible'],
                                        ['Contact', 'Numéro masqué'],
                                    ].map(([label, val]) => val ? (
                                        <div key={label} className="bg-slate-50/60 rounded-2xl p-3.5 border border-slate-200">
                                            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider mb-1">{label}</p>
                                            <p className="text-[#334155] text-sm font-semibold truncate">{val}</p>
                                        </div>
                                    ) : null)}
                                </div>

                                {(res.description || res.besoin) && (
                                    <div className="bg-amber-50 rounded-2xl p-4 border border-amber-200">
                                        <span className="text-amber-600 text-xs font-bold uppercase tracking-wider">Détail du besoin</span>
                                        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">{res.description || res.besoin}</p>
                                    </div>
                                )}

                                <PiecesJointes services={res.services} />

                                {dejaEnvoye ? (
                                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3">
                                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                                        <p className="text-emerald-700 font-bold text-xs tracking-wide uppercase">Devis transmis avec succès</p>
                                    </div>
                                ) : (
                                    <div className="bg-slate-50/80 rounded-2xl p-5 border border-slate-200 space-y-4">
                                        <span className="text-slate-600 text-xs font-bold uppercase tracking-wider">Formuler une offre</span>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <input
                                                type="number"
                                                placeholder="Prix proposé (FCFA) *"
                                                value={montant[res.id] || ''}
                                                onChange={e => setMontant(p => ({ ...p, [res.id]: e.target.value }))}
                                                className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] bg-slate-50 border border-slate-200 focus:border-amber-400 text-[#061a3a] placeholder-slate-600 rounded-xl px-4 py-3 text-sm outline-none font-bold"
                                            />
                                            <textarea
                                                placeholder="Précisions sur l'intervention..."
                                                value={description[res.id] || ''}
                                                onChange={e => setDescription(p => ({ ...p, [res.id]: e.target.value }))}
                                                className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] sm:col-span-2 bg-slate-50 border border-slate-200 focus:border-amber-400 text-[#061a3a] placeholder-slate-600 rounded-xl px-4 py-3 text-sm outline-none resize-none h-11"
                                            />
                                        </div>
                                        <button
                                            onClick={() => envoyerDevis(res.id)}
                                            disabled={sending === res.id}
                                            className="w-full py-3 bg-[#061a3a] hover:bg-[#0b2a57] text-white rounded-xl font-bold text-sm shadow-lg shadow-amber-400/20 transition-all active:scale-[0.99] disabled:opacity-50">
                                            {sending === res.id ? 'Transmission en cours...' : 'Envoyer ma proposition commerciale'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {activeSubTab === 'mesdevis' && (
                <div className="space-y-4 print:hidden">
                    {mesDevis.length === 0 ? (
                        <div className="text-center py-16 bg-white border border-slate-200 rounded-3xl text-slate-500 space-y-2 text-left">
                            <p className="text-sm font-medium">Aucun devis émis pour le moment.</p>
                        </div>
                    ) : mesDevis.map(devis => {
                        const res = devis.reservationDevis;
                        const statutDevis = {
                            EN_ATTENTE: { label: 'En attente de réponse', color: 'text-amber-700 bg-amber-50 border-amber-200' },
                            ACCEPTE: { label: 'Devis Accepté !', color: 'text-emerald-700 bg-emerald-50 border-emerald-200 shadow-[0_0_15px_rgba(52,211,153,0.1)]' },
                            REFUSE: { label: 'Décliné', color: 'text-red-600 bg-red-50 border-red-200' },
                        }[devis.statut] || { label: devis.statut, color: 'text-slate-500 bg-slate-100 border-slate-200' };

                        return (
                            <div key={devis.id} className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-xl text-left">
                                <div className="flex justify-between items-start flex-wrap gap-3">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-slate-500 uppercase">Devis #{devis.id}</span>
                                            <span className="text-slate-600">/</span>
                                            <span className="text-xs text-amber-600 font-semibold">Demande #{res?.id}</span>
                                        </div>
                                        <h4 className="text-lg font-bold text-[#061a3a] mt-0.5">{res?.clientNom || 'Client'}</h4>
                                    </div>
                                    <span className={`px-3.5 py-1 rounded-full text-xs font-bold border ${statutDevis.color}`}>{statutDevis.label}</span>
                                </div>

                                <div className="flex justify-between items-center bg-slate-50/80 rounded-2xl px-5 py-3.5 border border-slate-200">
                                    <span className="text-slate-500 text-xs uppercase font-bold tracking-wider">Montant convenu</span>
                                    <span className="font-black text-lg text-amber-700">{Number(devis.montant).toLocaleString()} FCFA</span>
                                </div>

                                {devis.description && (
                                    <p className="text-sm text-slate-500 bg-white rounded-2xl p-4 border border-slate-200 italic">« {devis.description} »</p>
                                )}

                                {devis.statut === 'ACCEPTE' && (
                                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">Justificatifs d'intervention requis</span>
                                            <button onClick={() => setDevisAImprimer(devis)} className="text-xs font-bold text-amber-700 hover:text-[#061a3a] underline">Imprimer le devis</button>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            {['photoAvant', 'photoApres'].map(type => (
                                                <div key={type} className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
                                                    <label className="flex-1 flex items-center gap-2 px-3 py-1.5 cursor-pointer truncate">
                                                        <span className="text-xs font-medium text-slate-600">{type === 'photoAvant' ? 'État initial' : 'Résultat final'}</span>
                                                        <input type="file" accept="image/*" className="!text-[#061a3a] placeholder:!text-slate-400 caret-[#061a3a] hidden" onChange={e => setPhotos(p => ({ ...p, [`${res?.id}_${type}`]: e.target.files[0] }))} />
                                                        {photos[`${res?.id}_${type}`] && <span className="text-[10px] text-emerald-700 font-bold ml-auto bg-emerald-50 px-2 py-0.5 rounded">Prêt</span>}
                                                    </label>
                                                    <button
                                                        onClick={() => envoyerPhotos(res?.id, type)}
                                                        disabled={uploadLoading === `${res?.id}_${type}` || !photos[`${res?.id}_${type}`]}
                                                        className="px-3 py-2 bg-[#061a3a] hover:bg-[#0b2a57] disabled:bg-slate-50 disabled:text-slate-600 text-white rounded-lg text-xs font-bold transition-all">
                                                        {uploadLoading === `${res?.id}_${type}` ? '...' : 'Upload'}
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {devisAImprimer && (
                <BonInterventionPrint
                    ref={printRef}
                    type="devis"
                    numero={`DEV-${devisAImprimer.id}`}
                    mission={devisAImprimer.reservationDevis}
                    client={{ nom: devisAImprimer.reservationDevis?.clientNom }}
                    description={devisAImprimer.description}
                    dateDocument={devisAImprimer.createdAt}
                    lignes={[{ label: 'Prestation proposée', montant: devisAImprimer.montant }]}
                />
            )}
        </div>
    );
}

// ════════════════════════════════════════════════════════════════
// ➕ MISSIONS PREMIUM : carte avec suivi d'étapes + page de gestion
// ════════════════════════════════════════════════════════════════
const ETAPES_FOURNISSEUR = ['Reçue', 'Validation admin', 'Confirmée', 'En cours', 'Bon envoyé', 'Validée'];
const ETAPE_INDEX_F = {
    EN_ATTENTE: 0, ASSIGNEE: 0, EN_VALIDATION_ADMIN: 1, ACCEPTEE: 2,
    EN_PREPARATION: 3, EN_COURS: 3, TERMINEE: 4, VALIDEE: 5
};

const FILTRES_F = [
    { id: 'tous', label: 'Toutes', test: () => true },
    { id: 'traiter', label: 'À traiter', test: m => ['EN_ATTENTE', 'ASSIGNEE'].includes(m?.statut) },
    { id: 'cours', label: 'En cours', test: m => ['EN_VALIDATION_ADMIN', 'ACCEPTEE', 'EN_PREPARATION', 'EN_COURS'].includes(m?.statut) },
    { id: 'client', label: 'Attente client', test: m => m?.statut === 'TERMINEE' },
    { id: 'terminees', label: 'Terminées', test: m => m?.statut === 'VALIDEE' },
    { id: 'annulees', label: 'Annulées', test: m => m?.statut === 'ANNULEE' },
];

function MissionCardFournisseur({ mission, actionLoad, onAccepter, onRefuser, onDemarrer, onBon, onMateriel, onChat }) {
    const [ouvert, setOuvert] = useState(false);
    const annulee = mission.statut === 'ANNULEE';
    const idx = ETAPE_INDEX_F[mission.statut] ?? 0;
    const nomService = mission.serviceNom || mission.service?.nom || 'Prestation de service';
    const nomClient = mission.client?.nom || mission.clientNom || 'Client';
    const telVisible = STATUTS_TELEPHONE_VISIBLE.includes(mission.statut);
    const cahier = mission.description || mission.besoin || lireServices(mission.services).description;
    const dateRdv = mission.dateSouhaitee || mission.dateIntervention;
    const s = lireServices(mission.services);
    const nbPieces = (Array.isArray(s.photos) ? s.photos.length : 0) + (Array.isArray(s.documents) ? s.documents.length : 0) + (s.vocal ? 1 : 0);

    return (
        <article className="bg-white border border-slate-200 hover:border-amber-200 rounded-3xl shadow-xl overflow-hidden transition-all relative text-left">
            <div className="absolute top-0 left-0 bottom-0 w-1 bg-[#061a3a] opacity-40" />

            <div className="flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6 pl-6">
                <div className="min-w-0">
                    <p className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">Mission #{mission.id} • {nomService}</p>
                    <h3 className="font-extrabold text-xl sm:text-2xl text-[#061a3a] mt-1 truncate">{nomClient}</h3>
                    <p className="text-xs text-slate-500 font-medium mt-1">
                        Téléphone :{' '}
                        <span className={`font-bold ${telVisible ? 'text-amber-700' : 'text-slate-500'}`}>
                            {telVisible ? (mission.client?.telephone || mission.telephone || 'Non spécifié') : "Numéro masqué (disponible après validation par l'Admin)"}
                        </span>
                    </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <button onClick={onChat} className="px-4 py-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 font-bold text-xs transition-all hover:bg-amber-100">Messagerie Client</button>
                    <StatutBadge statut={mission.statut} />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-100 border-y border-slate-100 text-xs">
                <div className="bg-white px-5 py-3 min-w-0">
                    <span className="text-slate-500 font-semibold block">Adresse exacte</span>
                    <strong className="text-[#061a3a] block truncate">{mission.adresseIntervention || mission.adresse || '—'}</strong>
                </div>
                <div className="bg-white px-5 py-3">
                    <span className="text-slate-500 font-semibold block">Horaires convenus</span>
                    <strong className="text-[#061a3a]">{dateRdv ? new Date(dateRdv).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Non spécifié'}</strong>
                </div>
                <div className="bg-white px-5 py-3">
                    <span className="text-slate-500 font-semibold block">Acompte versé</span>
                    <strong className="text-[#061a3a]">{mission.acompte ? `${Number(mission.acompte).toLocaleString('fr-FR')} FCFA` : 'Aucun acompte'}</strong>
                </div>
            </div>

            {annulee ? (
                <p className="px-6 py-4 text-sm font-semibold text-red-700 bg-red-50">Cette mission est annulée.</p>
            ) : (
                <div className="px-5 sm:px-6 py-5">
                    <div className="flex items-center">
                        {ETAPES_FOURNISSEUR.map((nom, i) => {
                            const fait = i < idx, courant = i === idx;
                            return (
                                <React.Fragment key={nom}>
                                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                                        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black border-2 transition ${fait ? 'bg-emerald-500 border-emerald-500 text-white' : courant ? 'bg-amber-400 border-amber-400 text-[#061a3a] ring-4 ring-amber-400/20' : 'bg-white border-slate-300 text-slate-400'}`}>
                                            {fait ? '✓' : i + 1}
                                        </div>
                                        <span className={`hidden sm:block text-[10px] font-bold ${courant ? 'text-[#061a3a]' : fait ? 'text-emerald-700' : 'text-slate-400'}`}>{nom}</span>
                                    </div>
                                    {i < ETAPES_FOURNISSEUR.length - 1 && <div className={`flex-1 h-0.5 mx-1 sm:-mt-5 ${i < idx ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
                                </React.Fragment>
                            );
                        })}
                    </div>
                    <p className="sm:hidden mt-3 text-center text-xs font-bold text-[#061a3a]">Étape {idx + 1}/6 : {ETAPES_FOURNISSEUR[idx]}</p>
                </div>
            )}

            {['ACCEPTEE', 'EN_COURS'].includes(mission.statut) && (
                <div className="px-5 sm:px-6 pb-4">
                    <SuiviMissionLive role="fournisseur" mission={mission} />
                </div>
            )}

            {ouvert && (
                <div className="px-5 sm:px-6 pb-5 space-y-3">
                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                        <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Cahier des charges client</span>
                        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed whitespace-pre-line">{cahier || 'Aucune description fournie.'}</p>
                    </div>
                    <PiecesJointes services={mission.services} />
                </div>
            )}

            <div className="flex flex-wrap items-center gap-3 px-5 sm:px-6 pb-5">
                {['EN_ATTENTE', 'ASSIGNEE'].includes(mission.statut) && (
                    <>
                        <button onClick={onAccepter} disabled={actionLoad === `${mission.id}_accepter`} className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-xl text-xs shadow-lg transition-all active:scale-95 disabled:opacity-50">
                            {actionLoad === `${mission.id}_accepter` ? 'Traitement...' : "Je suis partant — Envoyer à l'Admin"}
                        </button>
                        <button onClick={onRefuser} disabled={actionLoad === `${mission.id}_refuser`} className="px-6 py-3 bg-slate-50 hover:bg-rose-50 text-red-600 border border-transparent hover:border-rose-200 font-bold rounded-xl text-xs transition-all active:scale-95 disabled:opacity-50">
                            {actionLoad === `${mission.id}_refuser` ? 'Refus...' : 'Je ne suis pas disponible'}
                        </button>
                    </>
                )}

                {mission.statut === 'EN_VALIDATION_ADMIN' && (
                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3 w-full">
                        <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                        <p className="text-blue-700 font-bold text-xs tracking-wide uppercase">Transmission effectuée — En attente d'approbation de l'administration</p>
                    </div>
                )}

                {mission.statut === 'ACCEPTEE' && (
                    <button onClick={onDemarrer} disabled={actionLoad === `${mission.id}_demarrer`} className="px-6 py-3 bg-[#061a3a] hover:bg-[#0b2a57] text-white font-extrabold rounded-xl text-xs shadow-lg transition-all active:scale-95 disabled:opacity-50">
                        {actionLoad === `${mission.id}_demarrer` ? 'Démarrage...' : "Démarrer l'intervention"}
                    </button>
                )}

                {mission.statut === 'EN_COURS' && (
                    <>
                        <button onClick={onBon} className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-xl text-xs shadow-lg transition-all active:scale-95">
                            Remplir le Bon d'intervention & Terminer
                        </button>
                        <button onClick={onMateriel} className="px-4 py-3 bg-slate-50 hover:bg-slate-100 text-[#061a3a] font-bold rounded-xl text-xs transition-all">Signaler matériel manquant</button>
                    </>
                )}

                {mission.statut === 'EN_PREPARATION' && (
                    <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-center gap-3 w-full">
                        <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
                        <p className="text-orange-700 font-bold text-xs tracking-wide uppercase">Matériel manquant signalé — Reprise dès réception</p>
                    </div>
                )}

                {mission.statut === 'TERMINEE' && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 w-full">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <p className="text-emerald-700 font-bold text-xs tracking-wide uppercase">Bon envoyé — En attente de validation du client</p>
                    </div>
                )}

                <button onClick={() => setOuvert(o => !o)} className="ml-auto px-3 py-2 text-xs font-bold text-slate-500 hover:text-[#061a3a]">
                    {ouvert ? 'Masquer les détails' : `Voir les détails${nbPieces ? ` (${nbPieces} pièce${nbPieces > 1 ? 's' : ''} jointe${nbPieces > 1 ? 's' : ''})` : ''}`}
                </button>
            </div>
        </article>
    );
}

function MissionsGestionFournisseur({ missions, actionLoad, onAccepter, onRefuser, onDemarrer, onBon, onMateriel, onChat }) {
    const [filtre, setFiltre] = useState('tous');
    const [recherche, setRecherche] = useState('');

    const compteurs = useMemo(() => {
        const c = {};
        FILTRES_F.forEach(f => { c[f.id] = missions.filter(f.test).length; });
        return c;
    }, [missions]);

    const visibles = useMemo(() => {
        const f = FILTRES_F.find(x => x.id === filtre) || FILTRES_F[0];
        const q = recherche.trim().toLowerCase();
        return missions
            .filter(f.test)
            .filter(m => !q || [m.id, m.serviceNom, m.service?.nom, m.client?.nom, m.clientNom, m.adresse, m.adresseIntervention]
                .some(v => String(v ?? '').toLowerCase().includes(q)))
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }, [missions, filtre, recherche]);

    return (
        <section className="space-y-5 text-left">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-black text-[#061a3a]">Suivi de vos Interventions</h2>
                    <p className="text-xs text-slate-500 mt-0.5">Acceptez, démarrez et clôturez chaque mission depuis cette page.</p>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 text-xs font-bold">
                    {missions.length} mission{missions.length > 1 ? 's' : ''} au total
                </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-3 shadow-sm">
                <input
                    value={recherche}
                    onChange={e => setRecherche(e.target.value)}
                    placeholder="Rechercher par client, service, adresse ou numéro…"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-amber-400 rounded-xl px-4 py-2.5 text-sm text-[#061a3a] placeholder:text-slate-400 outline-none"
                />
                <div className="flex gap-2 overflow-x-auto pb-1 -mb-1">
                    {FILTRES_F.map(f => (
                        <button key={f.id} onClick={() => setFiltre(f.id)}
                            className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-bold border transition ${filtre === f.id ? 'bg-[#061a3a] text-white border-[#061a3a]' : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300'}`}>
                            {f.label} <span className={`ml-1 ${filtre === f.id ? 'text-amber-300' : 'text-slate-400'}`}>{compteurs[f.id]}</span>
                        </button>
                    ))}
                </div>
            </div>

            {missions.length === 0 ? (
                <div className="text-center py-20 bg-white border border-slate-200 rounded-3xl text-slate-500">
                    <p className="text-sm font-medium">Aucune mission ne vous est affectée pour le moment.</p>
                    <p className="text-xs text-slate-600 mt-2">Vos missions apparaîtront ici dès qu'un Admin vous assignera une réservation.</p>
                </div>
            ) : visibles.length === 0 ? (
                <div className="text-center py-14 bg-white border border-slate-200 rounded-3xl text-slate-500 space-y-3">
                    <p className="text-sm font-medium">Aucune mission ne correspond à ce filtre.</p>
                    <button onClick={() => { setFiltre('tous'); setRecherche(''); }} className="text-xs font-bold text-amber-600 underline">Réinitialiser les filtres</button>
                </div>
            ) : (
                <div className="space-y-5">
                    {visibles.map(m => (
                        <MissionCardFournisseur
                            key={m.id}
                            mission={m}
                            actionLoad={actionLoad}
                            onAccepter={() => onAccepter(m.id)}
                            onRefuser={() => onRefuser(m.id)}
                            onDemarrer={() => onDemarrer(m.id)}
                            onBon={() => onBon(m)}
                            onMateriel={() => onMateriel(m.id)}
                            onChat={() => onChat(m)}
                        />
                    ))}
                </div>
            )}
        </section>
    );
}

// ════════════════════════════════════════════════════════════════
// COMPOSANT PRINCIPAL
// ════════════════════════════════════════════════════════════════
export default function DashboardFournisseur({ setCurrentView }) {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('overview');
    const [data, setData] = useState(null);
    const [produits, setProduits] = useState([]);
    const [missions, setMissions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [actionLoad, setActionLoad] = useState(null);
    const [chatMission, setChatMission] = useState(null);
    const [bonMission, setBonMission] = useState(null);
    const [ajoutProduitOuvert, setAjoutProduitOuvert] = useState(false);
    const [lastSync, setLastSync] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [unreadMessagesProduits, setUnreadMessagesProduits] = useState(0);
    const dernierJson = useRef('');
    const token = localStorage.getItem('token');

    const chargerUnreadMessagesProduits = useCallback(async () => {
        if (!token) return;
        try {
            const res = await fetch(`${API}/api/messages/conversations-partenaire`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!res.ok) return;
            const json = await res.json();
            const list = Array.isArray(json?.data) ? json.data : [];
            const total = list.reduce((sum, c) => sum + Number(c.nonLus || 0), 0);
            setUnreadMessagesProduits(total);
        } catch {
            // Silencieux : le dashboard reste utilisable même si la messagerie est indisponible.
        }
    }, [token]);

    useEffect(() => {
        chargerUnreadMessagesProduits();
        const intervalMessages = setInterval(() => {
            if (!document.hidden) chargerUnreadMessagesProduits();
        }, 30000);
        return () => clearInterval(intervalMessages);
    }, [chargerUnreadMessagesProduits]);

    let currentUser = {};
    try { currentUser = JSON.parse(localStorage.getItem('user')) || {}; } catch { }

    const chargerDonnees = async () => {
        if (!token) return;
        try {
            const [dash, prods] = await Promise.all([getDashboardFournisseur(), getProduitsFournisseur()]);
            if (!dash.success) throw new Error(dash.message);
            const json = JSON.stringify([dash.data, prods.data]);
            if (json !== dernierJson.current) { // évite les re-rendus inutiles si rien n'a changé
                dernierJson.current = json;
                setData(dash.data);
                setMissions(dash.data.missions || []);
                setProduits(prods.data || []);
            }
            setError(null);
            setLastSync(new Date());
        } catch (e) {
            console.error(e);
            setError('Impossible de charger le dashboard.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        chargerDonnees();
        const interval = setInterval(() => {
            if (!document.hidden) chargerDonnees(); // pas de requête si l'onglet est caché
        }, 30000);
        return () => clearInterval(interval);
    }, [token]);

    // Remonter en haut à chaque changement de rubrique
    useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [activeTab]);

    const actualiser = async () => {
        if (refreshing) return;
        setRefreshing(true);
        try {
            await Promise.all([chargerDonnees(), chargerUnreadMessagesProduits()]);
        } finally {
            setRefreshing(false);
        }
    };

    const callAction = async (id, endpoint, nextStatut, body = {}) => {
        setActionLoad(`${id}_${endpoint}`);
        try {
            const r = await fetch(`${API}/api/missions/${id}/${endpoint}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(body)
            });
            const resData = await r.json().catch(() => ({}));
            if (r.ok && resData.success !== false) {
                setMissions(p => p.map(m => m.id === id ? { ...m, statut: nextStatut, ...body } : m));
            } else {
                alert(resData.message || `Erreur (${r.status})`);
            }
        } catch {
            alert('Erreur serveur');
        } finally {
            setActionLoad(null);
        }
    };

    const handlerActionSuccess = (id, nextStatut) => {
        setMissions(p => p.map(m => m.id === id ? { ...m, statut: nextStatut } : m));
    };

    const signalerMateriel = async (id) => {
        const desc = window.prompt('Décrivez le matériel manquant :');
        if (!desc) return;
        await callAction(id, 'materiel', 'EN_PREPARATION', { descriptionMateriel: desc, manqueMateriel: true });
        alert('Kanari Service a été notifié.');
    };

    if (!token) { setCurrentView && setCurrentView('login'); return null; }

    if (loading) return (
        <div className="flex items-center justify-center h-screen bg-slate-50 text-[#061a3a]">
            <div className="text-center space-y-4">
                <div className="relative w-16 h-16 mx-auto">
                    <div className="absolute inset-0 rounded-full border-2 border-amber-200 animate-ping" />
                    <div className="w-16 h-16 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto shadow-[0_0_15px_#a855f7]" />
                </div>
                <p className="text-slate-500 font-medium tracking-wide text-sm animate-pulse">Synchronisation sécurisée...</p>
            </div>
        </div>
    );

    if (error && !data) return (
        <div className="flex items-center justify-center h-screen bg-slate-50 p-4">
            <div className="bg-red-50 border border-red-200 rounded-3xl p-8 max-w-md text-center space-y-4">
                <p className="text-red-700 font-bold text-lg">{error}</p>
                <button onClick={() => window.location.reload()} className="px-6 py-2.5 bg-rose-500 hover:bg-rose-400 text-[#061a3a] rounded-xl text-xs font-bold transition-all">Réessayer</button>
            </div>
        </div>
    );

    const { profil, stats, commandesRecentes = [] } = data || {};
    // 'ASSIGNEE' est reconnu comme actif (même ensemble que le badge partagé).
    const missionsActives = missions.filter(m => !['TERMINEE', 'VALIDEE', 'ANNULEE'].includes(m.statut));
    const missionsATraiter = missions.filter(m => ['EN_ATTENTE', 'ASSIGNEE'].includes(m.statut));
    const badgeProfil = BADGE_PROFIL[profil?.statutKanari] || BADGE_PROFIL.EN_ATTENTE;

    const tabs = [
        { id: 'overview', label: "Vue d'ensemble" },
        { id: 'devis', label: 'AO & Devis' },
        { id: 'missions', label: 'Interventions', badge: missionsActives.length },
        { id: 'commandes', label: 'Commandes Shop' },
        { id: 'produits', label: 'Catalogue' },
        { id: 'messages-produits', label: 'Messages produits', badge: unreadMessagesProduits },
        { id: 'solde', label: 'Portefeuille' },
        { id: 'profil', label: 'Fiche Établissement' },
    ];

    return (
        <div className="min-h-screen bg-slate-50 text-[#061a3a] md:flex relative overflow-x-clip font-sans selection:bg-amber-200 selection:text-[#061a3a] print:bg-white print:block">
            <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-[#061a3a]/10 rounded-full blur-[140px] pointer-events-none print:hidden" />
            <div className="absolute bottom-0 right-10 w-[400px] h-[400px] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none print:hidden" />

            {/* ── Sidebar ordinateur : sticky sous la navbar, toujours visible ── */}
            <aside className={`hidden md:flex shrink-0 w-72 sticky ${NAV_TOP} self-start ${NAV_H_CALC} bg-white/90 backdrop-blur-xl p-6 flex-col gap-4 border-r border-slate-200 z-20 shadow-2xl text-left overflow-y-auto print:hidden`}>
                <div className="flex items-center gap-3 px-2 pt-2">
                    <div className="w-9 h-9 rounded-xl bg-amber-400 flex items-center justify-center shadow-lg shadow-amber-400/30">
                        <span className="font-black text-[#061a3a] text-base">K</span>
                    </div>
                    <div>
                        <h2 className="font-extrabold text-base tracking-tight text-[#061a3a] leading-none">Kanari Service</h2>
                        <span className="text-[10px] uppercase font-bold tracking-widest text-amber-600">Partner Portal</span>
                    </div>
                </div>
                <div className={`mt-2 rounded-2xl p-3 border ${badgeProfil.bg} ${badgeProfil.border} flex items-center gap-2`}>
                    <p className={`text-[11px] font-bold tracking-wide ${badgeProfil.text}`}>{badgeProfil.label}</p>
                </div>
                <nav className="flex flex-col gap-1.5 flex-1 mt-2">
                    <span className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Navigation</span>
                    {tabs.map(t => (
                        <button key={t.id} onClick={() => setActiveTab(t.id)} className={`text-left px-3.5 py-3 rounded-2xl text-xs font-bold transition-all flex items-center justify-between group ${activeTab === t.id ? 'bg-amber-50 border border-amber-200 text-[#061a3a] shadow-lg' : 'hover:bg-slate-50 text-slate-500 hover:text-[#334155] border border-transparent'}`}>
                            <span>{t.label}</span>
                            {t.badge > 0 && <span className="bg-amber-400 text-[#061a3a] text-[10px] px-2 py-0.5 rounded-full font-black">{t.badge}</span>}
                        </button>
                    ))}
                </nav>
            </aside>

            <div className="flex-1 min-w-0 relative z-10">

                {/* ── Menu mobile : barre d'onglets défilante, toujours visible sous la navbar ── */}
                <div className={`md:hidden sticky ${NAV_TOP} z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm print:hidden`}>
                    <div className="flex items-center justify-between px-4 pt-2.5">
                        <span className="text-[10px] uppercase font-bold tracking-widest text-amber-600">Partner Portal</span>
                        <button onClick={actualiser} disabled={refreshing} className="px-3 py-1.5 rounded-lg bg-slate-100 text-[#061a3a] text-[11px] font-bold disabled:opacity-60">{refreshing ? '...' : 'Actualiser'}</button>
                    </div>
                    <div className="flex gap-2 overflow-x-auto px-4 py-2.5">
                        {tabs.map(t => (
                            <button key={t.id} onClick={() => setActiveTab(t.id)}
                                className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-bold border transition ${activeTab === t.id ? 'bg-[#061a3a] border-[#061a3a] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
                                {t.label}
                                {t.badge > 0 && <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-black ${activeTab === t.id ? 'bg-amber-400 text-[#061a3a]' : 'bg-amber-400 text-[#061a3a]'}`}>{t.badge}</span>}
                            </button>
                        ))}
                    </div>
                </div>

                <main className="p-4 sm:p-6 md:p-10 max-w-7xl mx-auto space-y-8 print:hidden">
                    <header className="hidden md:flex items-center justify-between pb-4 border-b border-slate-200">
                        <div className="text-left">
                            <span className="text-xs font-bold uppercase tracking-widest text-amber-600">Espace de gestion</span>
                            <h1 className="text-2xl font-black text-[#061a3a] mt-0.5">{tabs.find(t => t.id === activeTab)?.label}</h1>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="hidden lg:inline text-[10px] font-semibold text-slate-500">{lastSync ? `Synchronisé à ${lastSync.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Synchronisation...'}</span>
                            <button onClick={actualiser} disabled={refreshing} className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 text-[#061a3a] font-bold text-xs flex items-center gap-2 transition-all disabled:opacity-60">{refreshing ? 'Actualisation...' : 'Actualiser'}</button>
                            <button onClick={() => window.history.back()} className="px-4 py-2 rounded-xl bg-[#061a3a] hover:bg-[#0b2a57] text-white font-bold text-xs flex items-center gap-2 transition-all">Retour</button>
                        </div>
                    </header>

                    <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#061a3a] via-[#0b2a57] to-[#123d70] p-6 sm:p-8 text-white shadow-2xl shadow-[#061a3a]/15 print:hidden">
                        <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border-[28px] border-white/5" />
                        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-56 w-56 rounded-full bg-amber-400/10 blur-3xl" />
                        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                            <div className="max-w-2xl">
                                <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] text-amber-200">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> Espace partenaire Kanari
                                </div>
                                <h2 className="mt-4 text-2xl sm:text-3xl font-black tracking-tight">Bonjour {profil?.nom || currentUser.nom || 'Partenaire'} 👋</h2>
                                <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100/85">Bienvenue dans votre espace de travail. Retrouvez vos missions, vos ventes, vos messages et vos revenus au même endroit.</p>
                                <div className="mt-5 flex flex-wrap gap-2">
                                    <button onClick={() => setActiveTab('missions')} className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-[#061a3a] shadow-lg shadow-amber-400/20 transition hover:bg-amber-300">Voir mes interventions</button>
                                    <button onClick={() => setActiveTab('messages-produits')} className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/15">Ouvrir mes messages {unreadMessagesProduits > 0 ? `(${unreadMessagesProduits})` : ''}</button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3 lg:min-w-[270px]">
                                <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100/70">Missions actives</p>
                                    <p className="mt-1 text-3xl font-black">{missionsActives.length}</p>
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100/70">Messages non lus</p>
                                    <p className="mt-1 text-3xl font-black">{unreadMessagesProduits}</p>
                                </div>
                                <div className="col-span-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-xs font-semibold text-blue-100/80">Statut de votre espace</span>
                                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${badgeProfil.bg} ${badgeProfil.text}`}>{badgeProfil.label}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {missionsATraiter.length > 0 && activeTab !== 'missions' && (
                        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                                <p className="text-sm font-bold text-amber-800 text-left">
                                    {missionsATraiter.length} mission{missionsATraiter.length > 1 ? 's' : ''} en attente de votre réponse.
                                </p>
                            </div>
                            <button onClick={() => setActiveTab('missions')} className="px-5 py-2.5 rounded-xl bg-[#061a3a] hover:bg-[#0b2a57] text-white text-xs font-black transition-all shrink-0">Répondre maintenant</button>
                        </div>
                    )}

                    {activeTab === 'overview' && (
                        <section className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                                <StatCard label="Missions actives" value={missionsActives.length} gradient="from-[#061a3a] to-amber-400" onClick={() => setActiveTab('missions')} />
                                <StatCard label="Missions traitées" value={stats?.totalMissions ?? 0} gradient="from-[#061a3a] to-amber-400" onClick={() => setActiveTab('missions')} />
                                <StatCard label="Ventes directes" value={stats?.totalCommandes ?? 0} gradient="from-[#061a3a] to-blue-400" onClick={() => setActiveTab('commandes')} />
                                <StatCard label="Chiffre d'affaires" value={`${stats?.totalRevenus?.toLocaleString() ?? 0} F`} gradient="from-emerald-500 to-teal-500" onClick={() => setActiveTab('solde')} />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
                                <button onClick={() => setActiveTab('messages-produits')} className="group rounded-2xl border border-amber-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-amber-900/5">
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-xl">💬</span>
                                        {unreadMessagesProduits > 0 && <span className="rounded-full bg-rose-500 px-2.5 py-1 text-[10px] font-black text-white">{unreadMessagesProduits} nouveau{unreadMessagesProduits > 1 ? 'x' : ''}</span>}
                                    </div>
                                    <h3 className="mt-4 text-sm font-black text-[#061a3a]">Messages produits</h3>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">Échangez avec vos clients au sujet de vos articles et commandes.</p>
                                    <span className="mt-4 inline-flex items-center gap-2 text-xs font-black text-amber-700">Ouvrir la messagerie <span className="transition group-hover:translate-x-1">→</span></span>
                                </button>
                                <button onClick={() => setActiveTab('produits')} className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-xl">🛍️</span>
                                    <h3 className="mt-4 text-sm font-black text-[#061a3a]">Ma vitrine</h3>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">Ajoutez des articles, actualisez vos prix et gérez votre catalogue.</p>
                                    <span className="mt-4 inline-flex items-center gap-2 text-xs font-black text-[#123d70]">Gérer mes produits <span className="transition group-hover:translate-x-1">→</span></span>
                                </button>
                                <button onClick={() => setActiveTab('solde')} className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-xl">💳</span>
                                    <h3 className="mt-4 text-sm font-black text-[#061a3a]">Mes revenus</h3>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">Consultez votre portefeuille, vos commissions et vos retraits.</p>
                                    <span className="mt-4 inline-flex items-center gap-2 text-xs font-black text-emerald-700">Voir mon portefeuille <span className="transition group-hover:translate-x-1">→</span></span>
                                </button>
                            </div>

                            <div className="rounded-3xl border border-amber-200 bg-white p-6 md:p-7 shadow-sm text-left">
                                <div className="flex items-start justify-between gap-4 flex-wrap">
                                    <div>
                                        <div className="text-xs font-black uppercase tracking-[.18em] text-amber-600">Récapitulatif de collaboration</div>
                                        <h3 className="mt-1 text-lg font-black text-[#061a3a]">Vos conditions Kanari</h3>
                                        <p className="mt-1 text-xs leading-5 text-slate-500">Les conditions détaillées restent celles de votre contrat accepté et des conditions particulières de chaque mission.</p>
                                    </div>
                                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700">Traçabilité active</span>
                                </div>
                                <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                                    {[
                                        ['Profil vérifié', 'Les informations et documents peuvent être contrôlés ou complétés par Kanari.'],
                                        ['Missions', 'Aucun volume minimum n’est garanti sauf accord écrit spécifique.'],
                                        ['Exécution', 'Le professionnel reste responsable de la qualité et de l’exécution technique.'],
                                        ['Paiements', 'Les paiements, commissions, annulations et litiges sont rattachés à une référence de mission.'],
                                        ['Respect client', 'Rendez-vous, consignes de sécurité et documents Kanari doivent être respectés.'],
                                        ['Transparence', 'Toute condition commerciale particulière doit être définie avant l’opération.'],
                                    ].map(([t, d]) => (
                                        <div key={t} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                            <p className="text-xs font-black text-[#061a3a]">{t}</p>
                                            <p className="mt-1 text-xs leading-5 text-slate-500">{d}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {missionsActives.length > 0 && (
                                <div className="bg-gradient-to-br from-purple-500/5 to-transparent border border-amber-200 rounded-3xl p-6 md:p-8 shadow-2xl space-y-4 text-left">
                                    <div className="flex items-center justify-between flex-wrap gap-2">
                                        <div>
                                            <h3 className="font-extrabold text-amber-700 text-base">Missions nécessitant votre attention</h3>
                                            <span className="text-xs text-slate-500">{missionsActives.length} dossier{missionsActives.length > 1 ? 's' : ''} en attente ou en cours</span>
                                        </div>
                                        <button onClick={() => setActiveTab('missions')} className="px-4 py-2 bg-[#061a3a] hover:bg-[#0b2a57] text-white rounded-xl text-xs font-black transition-all shadow-md">Ouvrir l'onglet</button>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                                        {missionsActives.slice(0, 3).map(m => (
                                            <div key={m.id} className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 flex flex-col justify-between space-y-3 hover:border-amber-400/40 transition-all text-left">
                                                <div className="flex justify-between items-start gap-2">
                                                    <div className="min-w-0">
                                                        <span className="text-[10px] uppercase font-extrabold text-slate-500">Réf #{m.id}</span>
                                                        <p className="font-extrabold text-[#061a3a] text-sm truncate max-w-[140px] mt-0.5">{m.client?.nom || m.clientNom || 'Client'}</p>
                                                    </div>
                                                    <StatutBadge statut={m.statut} />
                                                </div>
                                                <button onClick={() => setActiveTab('missions')} className="w-full py-2 bg-slate-50 hover:bg-amber-50 hover:text-amber-700 text-slate-500 rounded-xl text-xs font-bold transition-all text-center">Gérer l'intervention</button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    {activeTab === 'devis' && <OngletDevis token={token} />}

                    {activeTab === 'missions' && (
                        <MissionsGestionFournisseur
                            missions={missions}
                            actionLoad={actionLoad}
                            onAccepter={(id) => callAction(id, 'accepter', 'EN_VALIDATION_ADMIN')}
                            onRefuser={(id) => callAction(id, 'refuser', 'ANNULEE')}
                            onDemarrer={(id) => callAction(id, 'demarrer', 'EN_COURS')}
                            onBon={setBonMission}
                            onMateriel={signalerMateriel}
                            onChat={setChatMission}
                        />
                    )}

                    {activeTab === 'commandes' && (
                        <section className="space-y-6 text-left">
                            <div className="bg-white p-6 rounded-3xl border border-slate-200">
                                <h2 className="text-2xl font-black text-[#061a3a]">Commandes de la Boutique</h2>
                                <p className="text-slate-500 text-xs mt-1">Commandes payées : préparez, expédiez et suivez la livraison</p>
                            </div>
                            <OngletCommandesFournisseur />
                        </section>
                    )}

                    {activeTab === 'produits' && (
                        <section className="space-y-6 text-left">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200">
                                <div>
                                    <h2 className="text-2xl font-black text-[#061a3a]">Gestion du Catalogue</h2>
                                    <p className="text-slate-500 text-xs mt-1">Gérez vos produits en vente directe</p>
                                </div>
                                <button onClick={() => setAjoutProduitOuvert(true)} className="px-5 py-3 bg-[#061a3a] hover:bg-[#0b2a57] text-white rounded-2xl text-xs font-black shadow-lg shadow-amber-400/20 transition-all active:scale-95">
                                    + Ajouter un produit
                                </button>
                            </div>
                            {produits.length === 0 ? (
                                <div className="text-center py-20 bg-white border border-slate-200 rounded-3xl text-slate-500">
                                    <p className="text-sm font-medium">Aucun produit dans votre vitrine.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-left">
                                    {produits.map(p => (
                                        <CarteProduit key={p.id} produit={p}
                                            onSupprimer={() => { if (window.confirm('Supprimer cet article ?')) deleteProduit(p.id).then(() => setProduits(prev => prev.filter(x => x.id !== p.id))); }} />
                                    ))}
                                </div>
                            )}
                        </section>
                    )}

                    {activeTab === 'solde' && (
                        <section className="space-y-6 text-left">
                            <div className="bg-white p-6 rounded-3xl border border-slate-200">
                                <h2 className="text-2xl font-black text-[#061a3a]">Flux Financiers</h2>
                                <p className="text-slate-500 text-xs mt-1">Vos gains, commissions, retraits et récompenses</p>
                            </div>
                            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-2xl">
                                <PortefeuilleFournisseur />
                            </div>
                        </section>
                    )}

                    {activeTab === 'profil' && (
                        <section className="space-y-6 text-left">
                            <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-2xl max-w-2xl">
                                <h2 className="text-xl font-black text-[#061a3a] border-b border-slate-200 pb-3">Informations de l'Établissement</h2>
                                <div className="divide-y divide-slate-100 pt-2">
                                    {[
                                        ['Responsable légal', profil?.nom || currentUser.nom || '—'],
                                        ['Téléphone Pro.', profil?.telephone || profil?.userFournisseur?.telephone || currentUser.telephone || '—'],
                                        ['Email professionnel', profil?.email || currentUser.email || '—'],
                                        ['Siège / Adresse', profil?.adresse || '—'],
                                        ['Secteur / Quartier', profil?.quartier || '—'],
                                        ['Capacité de Transport', profil?.hasTransport ? 'Véhiculé' : 'Non véhiculé'],
                                        ['Outillage Pro.', profil?.hasMateriel ? 'Équipement complet' : 'À vérifier'],
                                        ['Indice de satisfaction', profil?.note > 0 ? `${profil.note.toFixed(1)} / 5` : 'Nouveau partenaire (Non noté)'],
                                    ].map(([label, val]) => (
                                        <div key={label} className="flex justify-between items-center gap-4 py-3.5">
                                            <span className="text-slate-500 text-sm">{label}</span>
                                            <span className="font-extrabold text-[#061a3a] text-right text-sm">{val}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </section>
                    )}

                    {activeTab === 'messages-produits' && (
                        <section className="space-y-5 text-left">
                            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#061a3a] to-[#123d70] p-6 sm:p-7 text-white shadow-xl">
                                <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full border-[18px] border-white/5" />
                                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-[.18em] text-amber-300">Communication boutique</span>
                                        <h2 className="mt-2 text-2xl font-black">Messages produits</h2>
                                        <p className="mt-1 max-w-xl text-sm leading-6 text-blue-100/80">Répondez aux questions des clients, clarifiez les détails des articles et gardez vos échanges au même endroit.</p>
                                    </div>
                                    <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 text-center backdrop-blur-sm">
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100/70">Messages non lus</p>
                                        <p className="mt-1 text-3xl font-black text-amber-300">{unreadMessagesProduits}</p>
                                    </div>
                                </div>
                            </div>
                            <div className="rounded-3xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm">
                                <InboxPartenaireProduits onUnreadChange={setUnreadMessagesProduits} />
                            </div>
                        </section>
                    )}
                </main>
            </div>

            {chatMission && <ChatModal mission={chatMission} userId={currentUser.id} onClose={() => setChatMission(null)} />}

            {bonMission && (
                <BonInterventionModal
                    mission={bonMission}
                    token={token}
                    onClose={() => setBonMission(null)}
                    onSuccess={handlerActionSuccess}
                />
            )}

            {ajoutProduitOuvert && (
                <AjouterProduitModal onClose={() => setAjoutProduitOuvert(false)} onSuccess={(nouveauProduit) => setProduits(prev => [nouveauProduit, ...prev])} />
            )}
        </div>
    );
}