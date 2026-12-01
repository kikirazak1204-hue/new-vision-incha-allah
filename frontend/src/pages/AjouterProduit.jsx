
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    PackagePlus,
    ImagePlus,
    Upload,
    X,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Tag,
    FileText,
    Coins,
    Sparkles,
    ShoppingBag,
    ShieldCheck,
    Image as ImageIcon,
    RefreshCw
} from 'lucide-react';

import { getDashboardFournisseur, addProduit } from '../util/api';
import { useNotification } from '../context/NotificationContext.jsx';

export default function AjouterProduit() {
    const [form, setForm] = useState({
        nom: '',
        description: '',
        prix: '',
        serviceId: ''
    });

    const [image, setImage] = useState(null);
    const [previewImageUrl, setPreviewImageUrl] = useState(null);
    const [message, setMessage] = useState('');
    const [messageType, setMessageType] = useState('');
    const [loading, setLoading] = useState(false);
    const [loadingService, setLoadingService] = useState(true);

    const fileInputRef = useRef(null);
    const navigate = useNavigate();
    const { showNotification } = useNotification();

    // ==========================================
    // RÉCUPÉRATION DU SERVICE FOURNISSEUR
    // ==========================================

    useEffect(() => {
        let mounted = true;

        const fetchServiceId = async () => {
            try {
                setLoadingService(true);

                const res = await getDashboardFournisseur();

                const id =
                    res.data?.profil?.serviceFournisseur?.id ||
                    res.data?.profil?.serviceFournisseur?._id;

                if (mounted && id) {
                    setForm(prev => ({
                        ...prev,
                        serviceId: id
                    }));
                }

                if (mounted && !id) {
                    setMessage("Impossible de récupérer votre service.");
                    setMessageType('error');
                }

            } catch (err) {
                console.error('Erreur récupération serviceId:', err);

                if (mounted) {
                    setMessage('Impossible de récupérer votre service.');
                    setMessageType('error');
                }
            } finally {
                if (mounted) setLoadingService(false);
            }
        };

        fetchServiceId();

        return () => {
            mounted = false;
        };
    }, []);

    // ==========================================
    // GESTION DES CHAMPS
    // ==========================================

    const handleChange = (e) => {
        const { name, value } = e.target;

        setForm(prev => ({
            ...prev,
            [name]: value
        }));

        if (message) {
            setMessage('');
            setMessageType('');
        }
    };

    // ==========================================
    // GESTION IMAGE
    // ==========================================

    const handleImageChange = (e) => {
        const file = e.target.files?.[0] || null;

        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setMessage("Veuillez sélectionner une image valide.");
            setMessageType('error');
            e.target.value = '';
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setMessage("L'image ne doit pas dépasser 5 Mo.");
            setMessageType('error');
            e.target.value = '';
            return;
        }

        setImage(file);

        const reader = new FileReader();

        reader.onload = () => {
            setPreviewImageUrl(reader.result);
        };

        reader.onerror = () => {
            setMessage("Impossible de lire cette image.");
            setMessageType('error');
        };

        reader.readAsDataURL(file);

        setMessage('');
        setMessageType('');
    };

    const removeImage = () => {
        setImage(null);
        setPreviewImageUrl(null);

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    // ==========================================
    // SOUMISSION DU FORMULAIRE
    // ==========================================

    const handleSubmit = async (e) => {
        e.preventDefault();

        setMessage('');
        setMessageType('');

        if (
            !form.nom.trim() ||
            !form.prix ||
            !form.serviceId
        ) {
            setMessage(
                "Veuillez remplir tous les champs obligatoires."
            );
            setMessageType('error');
            return;
        }

        if (
            !Number.isFinite(Number(form.prix)) ||
            Number(form.prix) <= 0
        ) {
            setMessage("Le prix doit être un nombre positif.");
            setMessageType('error');
            return;
        }

        const data = new FormData();

        data.append('nom', form.nom.trim());
        data.append(
            'description',
            form.description?.trim() || ''
        );
        data.append('prix', String(form.prix));
        data.append('serviceId', String(form.serviceId));

        if (image) {
            data.append('image', image);
        }

        setLoading(true);

        try {
            const res = await addProduit(data);

            if (res.success) {
                setMessage('Produit ajouté avec succès !');
                setMessageType('success');

                showNotification({
                    title: 'Produit ajouté avec succès',
                    body: `Le produit "${form.nom.trim()}" est désormais disponible dans votre catalogue.`,
                    categorie: 'Boutique',
                    image: previewImageUrl
                });

                setForm(prev => ({
                    nom: '',
                    description: '',
                    prix: '',
                    serviceId: prev.serviceId
                }));

                setImage(null);
                setPreviewImageUrl(null);

                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }

                setTimeout(() => {
                    navigate('/dashboard-fournisseur');
                }, 1500);

            } else {
                setMessage(
                    res.message || "Échec de l'ajout du produit."
                );
                setMessageType('error');
            }

        } catch (err) {
            console.error('Erreur ajout produit:', err);

            setMessage(
                err.response?.data?.message ||
                "Une erreur est survenue lors de l'ajout du produit."
            );

            setMessageType('error');

        } finally {
            setLoading(false);
        }
    };

    // ==========================================
    // INTERFACE
    // ==========================================

    return (
        <div className="min-h-screen bg-[#071426] text-white overflow-hidden selection:bg-[#D5AD60]/30">

            {/* FOND DÉCORATIF */}

            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-40 -right-40 w-[500px] h-[500px] bg-blue-500/[0.07] rounded-full blur-[120px]" />
                <div className="absolute bottom-0 -left-40 w-[400px] h-[400px] bg-[#D5AD60]/[0.04] rounded-full blur-[120px]" />
            </div>

            <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">

                {/* =================================
                    NAVIGATION
                ================================= */}

                <div className="flex items-center justify-between mb-10">

                    <button
                        type="button"
                        onClick={() => navigate('/dashboard-fournisseur')}
                        className="group flex items-center gap-3 text-slate-400 hover:text-white transition-all"
                    >
                        <span className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center group-hover:bg-[#D5AD60] group-hover:text-[#071426] transition-all">
                            <ArrowLeft size={19} />
                        </span>

                        <span className="text-sm font-semibold">
                            Retour au tableau de bord
                        </span>
                    </button>

                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E8C77E] to-[#B78B3E] flex items-center justify-center text-[#071426] font-black text-xl">
                            K
                        </div>

                        <div>
                            <p className="text-sm font-black tracking-[0.16em]">
                                KANARI
                            </p>
                            <p className="text-[#D5AD60] text-[9px] font-bold tracking-[0.25em]">
                                SERVICE
                            </p>
                        </div>
                    </div>
                </div>

                {/* =================================
                    EN-TÊTE
                ================================= */}

                <section className="relative overflow-hidden rounded-[30px] md:rounded-[36px] border border-white/10 bg-gradient-to-br from-[#17375C] via-[#10213A] to-[#09172B] p-7 md:p-10 mb-8">

                    <div className="absolute -right-20 -top-32 w-80 h-80 rounded-full border border-[#D5AD60]/10" />

                    <div className="absolute -right-5 -top-20 w-64 h-64 rounded-full border border-[#D5AD60]/10" />

                    <div className="relative z-10 max-w-2xl">

                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D5AD60]/10 border border-[#D5AD60]/20 mb-5">
                            <Sparkles size={14} className="text-[#D5AD60]" />

                            <span className="text-[#E8C77E] text-[10px] font-black uppercase tracking-[0.2em]">
                                Espace fournisseur
                            </span>
                        </div>

                        <h1 className="text-3xl md:text-5xl font-black leading-tight">
                            Ajouter un
                            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-[#E8C77E] to-[#B78B3E]">
                                nouveau produit.
                            </span>
                        </h1>

                        <p className="text-slate-300 text-sm md:text-base leading-relaxed mt-5 max-w-xl">
                            Enrichissez votre catalogue et présentez vos produits aux clients de Kanari. Ajoutez une belle image, une description claire et un prix.
                        </p>

                        <div className="flex items-center gap-2 mt-6 text-[#E8C77E] text-xs font-bold">
                            <ShieldCheck size={17} />
                            Gestion professionnelle de votre catalogue
                        </div>
                    </div>
                </section>

                {/* =================================
                    MESSAGE
                ================================= */}

                {message && (
                    <div className={`mb-6 p-4 rounded-2xl border flex items-center gap-3 ${
                        messageType === 'success'
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                            : 'bg-red-500/10 border-red-500/20 text-red-300'
                    }`}>
                        {messageType === 'success'
                            ? <CheckCircle2 size={21} />
                            : <AlertCircle size={21} />
                        }

                        <p className="text-sm font-semibold">
                            {message}
                        </p>
                    </div>
                )}

                {/* =================================
                    FORMULAIRE
                ================================= */}

                <form
                    onSubmit={handleSubmit}
                    className="grid grid-cols-1 lg:grid-cols-5 gap-6"
                >

                    {/* COLONNE FORMULAIRE */}

                    <div className="lg:col-span-3 space-y-6">

                        {/* INFORMATIONS PRODUIT */}

                        <section className="bg-[#10213A] border border-white/[0.07] rounded-[28px] p-6 md:p-8">

                            <div className="flex items-center gap-3 mb-7">
                                <div className="w-12 h-12 rounded-2xl bg-[#D5AD60]/10 flex items-center justify-center">
                                    <ShoppingBag size={22} className="text-[#D5AD60]" />
                                </div>

                                <div>
                                    <h2 className="text-lg font-black">
                                        Informations du produit
                                    </h2>

                                    <p className="text-slate-500 text-xs mt-1">
                                        Présentez votre article aux clients.
                                    </p>
                                </div>
                            </div>

                            {/* NOM */}

                            <div className="mb-6">
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-300 mb-3">
                                    <Tag size={15} className="text-[#D5AD60]" />
                                    Nom du produit
                                    <span className="text-red-400">*</span>
                                </label>

                                <input
                                    name="nom"
                                    type="text"
                                    placeholder="Ex : Huile végétale, sac artisanal..."
                                    value={form.nom}
                                    onChange={handleChange}
                                    required
                                    maxLength={120}
                                    className="w-full bg-[#071426] border border-white/10 rounded-2xl px-5 py-4 text-white text-sm outline-none placeholder:text-slate-600 focus:border-[#D5AD60]/60 focus:ring-2 focus:ring-[#D5AD60]/10 transition-all"
                                />

                                <p className="text-slate-600 text-[10px] mt-2 text-right">
                                    {form.nom.length}/120
                                </p>
                            </div>

                            {/* DESCRIPTION */}

                            <div className="mb-6">
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-300 mb-3">
                                    <FileText size={15} className="text-[#D5AD60]" />
                                    Description du produit
                                </label>

                                <textarea
                                    name="description"
                                    placeholder="Décrivez votre produit, ses caractéristiques, sa qualité, son utilisation..."
                                    value={form.description}
                                    onChange={handleChange}
                                    rows={5}
                                    maxLength={1500}
                                    className="w-full resize-y min-h-[130px] bg-[#071426] border border-white/10 rounded-2xl px-5 py-4 text-white text-sm outline-none placeholder:text-slate-600 focus:border-[#D5AD60]/60 focus:ring-2 focus:ring-[#D5AD60]/10 transition-all leading-relaxed"
                                />

                                <p className="text-slate-600 text-[10px] mt-2 text-right">
                                    {form.description.length}/1500
                                </p>
                            </div>

                            {/* PRIX */}

                            <div>
                                <label className="flex items-center gap-2 text-xs font-bold text-slate-300 mb-3">
                                    <Coins size={15} className="text-[#D5AD60]" />
                                    Prix de vente
                                    <span className="text-red-400">*</span>
                                </label>

                                <div className="relative">
                                    <input
                                        name="prix"
                                        type="number"
                                        min="1"
                                        step="1"
                                        placeholder="Ex : 5000"
                                        value={form.prix}
                                        onChange={handleChange}
                                        required
                                        className="w-full bg-[#071426] border border-white/10 rounded-2xl px-5 py-4 pr-24 text-white text-lg font-bold outline-none placeholder:text-slate-600 focus:border-[#D5AD60]/60 focus:ring-2 focus:ring-[#D5AD60]/10 transition-all"
                                    />

                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 text-[#D5AD60] text-xs font-black">
                                        FCFA
                                    </div>
                                </div>

                                <p className="text-slate-500 text-[10px] mt-2">
                                    Indiquez le prix en francs CFA.
                                </p>
                            </div>
                        </section>

                        {/* IMAGE PRODUIT */}

                        <section className="bg-[#10213A] border border-white/[0.07] rounded-[28px] p-6 md:p-8">

                            <div className="flex items-center gap-3 mb-7">
                                <div className="w-12 h-12 rounded-2xl bg-[#D5AD60]/10 flex items-center justify-center">
                                    <ImagePlus size={22} className="text-[#D5AD60]" />
                                </div>

                                <div>
                                    <h2 className="text-lg font-black">
                                        Image du produit
                                    </h2>

                                    <p className="text-slate-500 text-xs mt-1">
                                        Une belle photo attire davantage les clients.
                                    </p>
                                </div>
                            </div>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleImageChange}
                                className="hidden"
                            />

                            {!previewImageUrl ? (

                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="w-full min-h-[230px] border-2 border-dashed border-white/15 hover:border-[#D5AD60]/60 bg-[#071426]/60 hover:bg-[#D5AD60]/[0.04] rounded-[24px] flex flex-col items-center justify-center text-center p-7 transition-all group"
                                >
                                    <div className="w-16 h-16 rounded-2xl bg-[#D5AD60]/10 group-hover:bg-[#D5AD60]/20 flex items-center justify-center mb-5 transition-all">
                                        <Upload size={27} className="text-[#D5AD60]" />
                                    </div>

                                    <h3 className="text-white font-black text-base mb-2">
                                        Ajouter une photo
                                    </h3>

                                    <p className="text-slate-500 text-xs max-w-xs leading-relaxed">
                                        Cliquez ici pour sélectionner une image depuis votre téléphone ou votre ordinateur.
                                    </p>

                                    <span className="mt-5 px-5 py-2.5 rounded-xl bg-[#D5AD60]/10 text-[#E8C77E] text-xs font-bold">
                                        Parcourir les fichiers
                                    </span>
                                </button>

                            ) : (

                                <div className="relative rounded-[24px] overflow-hidden border border-[#D5AD60]/30 bg-[#071426]">
                                    <img
                                        src={previewImageUrl}
                                        alt="Aperçu du produit"
                                        className="w-full h-64 md:h-80 object-contain bg-[#071426]"
                                    />

                                    <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 to-transparent flex items-end justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-white text-sm font-bold truncate">
                                                {image?.name}
                                            </p>

                                            <p className="text-slate-300 text-[10px] mt-1">
                                                {image
                                                    ? `${(image.size / 1024 / 1024).toFixed(2)} Mo`
                                                    : ''}
                                            </p>
                                        </div>

                                        <div className="flex gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => fileInputRef.current?.click()}
                                                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                                                title="Changer l'image"
                                            >
                                                <RefreshCw size={17} />
                                            </button>

                                            <button
                                                type="button"
                                                onClick={removeImage}
                                                className="w-10 h-10 rounded-xl bg-red-500/80 hover:bg-red-500 flex items-center justify-center"
                                                title="Supprimer l'image"
                                            >
                                                <X size={18} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <p className="text-slate-500 text-[10px] mt-4 flex items-center gap-2">
                                <ImageIcon size={13} className="text-[#D5AD60]" />
                                Formats image acceptés · Maximum 5 Mo.
                            </p>
                        </section>
                    </div>

                    {/* COLONNE DROITE */}

                    <div className="lg:col-span-2 space-y-6">

                        {/* APERÇU */}

                        <section className="bg-[#10213A] border border-white/[0.07] rounded-[28px] p-6">

                            <div className="flex items-center gap-3 mb-6">
                                <div className="w-11 h-11 rounded-xl bg-[#D5AD60]/10 flex items-center justify-center">
                                    <ShoppingBag size={20} className="text-[#D5AD60]" />
                                </div>

                                <div>
                                    <h2 className="font-black text-base">
                                        Aperçu du produit
                                    </h2>
                                    <p className="text-slate-500 text-[10px] mt-1">
                                        Visualisation avant publication
                                    </p>
                                </div>
                            </div>

                            <div className="overflow-hidden rounded-2xl bg-[#071426] border border-white/10">

                                <div className="h-48 bg-[#0B192D] flex items-center justify-center overflow-hidden">
                                    {previewImageUrl ? (
                                        <img
                                            src={previewImageUrl}
                                            alt="Aperçu"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="text-center">
                                            <PackagePlus size={42} className="text-slate-700 mx-auto mb-3" />
                                            <p className="text-slate-600 text-xs">
                                                Votre image apparaîtra ici
                                            </p>
                                        </div>
                                    )}
                                </div>

                                <div className="p-5">
                                    <span className="inline-flex items-center gap-1 text-[#D5AD60] text-[9px] uppercase font-black tracking-wider mb-3">
                                        <Sparkles size={12} />
                                        Catalogue Kanari
                                    </span>

                                    <h3 className="text-white font-black text-lg break-words">
                                        {form.nom.trim() || "Nom de votre produit"}
                                    </h3>

                                    <p className="text-slate-500 text-xs leading-relaxed mt-2 line-clamp-3 whitespace-pre-line">
                                        {form.description || "La description de votre produit apparaîtra ici."}
                                    </p>

                                    <div className="border-t border-white/10 mt-5 pt-4 flex items-center justify-between gap-2">
                                        <span className="text-slate-500 text-[10px] font-bold uppercase">
                                            Prix indicatif
                                        </span>

                                        <p className="text-[#E8C77E] font-black text-xl">
                                            {form.prix
                                                ? Number(form.prix).toLocaleString('fr-FR')
                                                : '0'
                                            }
                                            <span className="text-xs ml-1">FCFA</span>
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* SERVICE ASSOCIÉ */}

                        <section className="bg-[#10213A] border border-white/[0.07] rounded-[28px] p-6">

                            <div className="flex items-center gap-3 mb-5">
                                <div className="w-11 h-11 rounded-xl bg-[#D5AD60]/10 flex items-center justify-center">
                                    <ShieldCheck size={20} className="text-[#D5AD60]" />
                                </div>

                                <div>
                                    <h2 className="font-black text-base">
                                        Service associé
                                    </h2>

                                    <p className="text-slate-500 text-[10px] mt-1">
                                        Votre service fournisseur
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-2xl bg-[#071426] border border-white/10 p-4">
                                {loadingService ? (
                                    <div className="flex items-center gap-3 text-slate-400 text-xs">
                                        <Loader2 size={17} className="animate-spin text-[#D5AD60]" />
                                        Récupération du service...
                                    </div>
                                ) : form.serviceId ? (
                                    <div className="flex items-center gap-3">
                                        <CheckCircle2 size={19} className="text-emerald-400" />

                                        <div>
                                            <p className="text-white text-sm font-bold">
                                                Service associé récupéré
                                            </p>

                                            <p className="text-slate-500 text-[10px] mt-1">
                                                Votre produit sera lié à votre service.
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-red-400 text-xs">
                                        Service introuvable. Contactez l'administration.
                                    </p>
                                )}
                            </div>
                        </section>

                        {/* CONSEIL */}

                        <section className="rounded-[24px] border border-[#D5AD60]/20 bg-[#D5AD60]/[0.05] p-5">
                            <div className="flex items-center gap-3 mb-3">
                                <Sparkles size={18} className="text-[#D5AD60]" />

                                <h3 className="text-[#E8C77E] text-sm font-black">
                                    Conseil Kanari
                                </h3>
                            </div>

                            <p className="text-slate-400 text-xs leading-relaxed">
                                Utilisez une photo nette, un nom précis et une description détaillée. Ces éléments facilitent la compréhension de votre offre par les clients.
                            </p>
                        </section>

                        {/* BOUTON VALIDATION */}

                        <button
                            type="submit"
                            disabled={loading || loadingService || !form.serviceId}
                            className={`w-full rounded-2xl py-5 px-5 flex items-center justify-center gap-3 font-black text-sm transition-all ${
                                loading || loadingService || !form.serviceId
                                    ? 'bg-white/10 text-slate-500 cursor-not-allowed'
                                    : 'bg-gradient-to-r from-[#D5AD60] to-[#E8C77E] text-[#071426] hover:brightness-110 hover:-translate-y-1 shadow-[0_12px_35px_rgba(213,173,96,0.15)] active:scale-[0.98]'
                            }`}
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={20} className="animate-spin" />
                                    Ajout en cours...
                                </>
                            ) : (
                                <>
                                    <PackagePlus size={20} />
                                    Ajouter le produit
                                </>
                            )}
                        </button>

                        <p className="text-center text-slate-600 text-[10px] leading-relaxed">
                            En ajoutant ce produit, vous confirmez l'exactitude des informations renseignées.
                        </p>
                    </div>
                </form>

                {/* FOOTER */}

                <footer className="mt-12 pb-5 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <p className="text-slate-600 text-xs">
                        © Kanari Service · Niamey, Niger
                    </p>

                    <p className="text-slate-600 text-[10px] tracking-wider">
                        DES SOLUTIONS RAPIDES, FIABLES ET PROFESSIONNELLES
                    </p>
                </footer>
            </main>
        </div>
    );
}
