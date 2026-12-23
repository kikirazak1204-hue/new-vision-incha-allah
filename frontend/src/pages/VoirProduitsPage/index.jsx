import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Search, ShoppingBag, ShoppingCart, Moon, Sun,
  Heart, Eye, MessageCircle, ChevronLeft, ChevronRight, X, SlidersHorizontal,
  Sparkles, ShieldCheck, Truck, RefreshCw, ImageOff, Plus, Minus,
  CheckCircle2, AlertCircle, Package, Store, Flame, Grid2X2, ListFilter
} from 'lucide-react';
import { usePanier } from '../../context/PanierContext';
import DrawerMessagePartenaire from '../../components/DrawerMessagePartenaire';

const API_BASE = (import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com')
  .replace(/\/api\/?$/i, '').replace(/\/+$/, '');

function getAuthSession() {
  try {
    const token = localStorage.getItem('token') || '';
    const rawUser = localStorage.getItem('user');
    const user = rawUser ? JSON.parse(rawUser) : null;
    return { token, userId: user?.id ?? null };
  } catch { return { token: '', userId: null }; }
}

function getProductKey(product, index = 0) {
  return String(product?.id ?? product?._id ?? product?.produitId ?? product?.code ?? product?.sku ?? product?.nom ?? `prod-${index}`);
}

function resolveImage(value) {
  if (!value) return '';
  if (typeof value === 'object') {
    value = value.url ?? value.src ?? value.path ?? value.imageUrl ?? value.secure_url ?? value.location ?? '';
  }
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const clean = raw.replace(/^\/+/, '');
  return clean.startsWith('uploads/') ? `${API_BASE}/${clean}` : `${API_BASE}/uploads/${clean}`;
}

// Accepte plusieurs formats courants renvoyés par les API : images[], photos[], galerie[], etc.
function getProductImages(product) {
  if (!product) return [];
  const candidates = [
    product.images, product.photos, product.galerie, product.gallery,
    product.medias, product.fichiers, product.imageUrls, product.pictures,
    product.image, product.photo, product.imageUrl, product.urlImage, product.cover
  ];
  const result = [];
  const add = item => {
    if (Array.isArray(item)) { item.forEach(add); return; }
    const url = resolveImage(item);
    if (url && !result.includes(url)) result.push(url);
  };
  candidates.forEach(add);
  return result;
}

function formatPrice(price) {
  const value = Number(String(price ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(value) && value > 0 ? `${value.toLocaleString('fr-FR')} FCFA` : 'Prix à confirmer';
}

function ProductVisual({ product, className = '', imageIndex = 0, onImageError }) {
  const images = getProductImages(product);
  const [failed, setFailed] = useState(false);
  const src = images[imageIndex] || images[0] || '';
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return (
    <div className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-[#edf2f8] to-[#fff7e5] text-[#16345c] ${className}`}>
      <div className="flex flex-col items-center gap-2"><ImageOff size={30} strokeWidth={1.5}/><span className="text-xs font-semibold">Photo non disponible</span></div>
    </div>
  );
  return <img src={src} alt={product?.nom || 'Produit Kanari'} loading="lazy" onError={() => { setFailed(true); onImageError?.(src); }} className={`h-full w-full object-cover ${className}`}/>;
}

function ProductCard({ product, index, onOpen, onAdd, adding, dark, onFavorite, favorite }) {
  const images = getProductImages(product);
  const [imageIndex, setImageIndex] = useState(0);
  const id = getProductKey(product, index);
  useEffect(() => setImageIndex(0), [id, images.length]);
  const stop = fn => event => { event.stopPropagation(); fn?.(event); };
  return (
    <article onClick={() => onOpen(product)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onOpen(product)} role="button" tabIndex={0}
      className={`group flex h-full cursor-pointer flex-col overflow-hidden rounded-[24px] border transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl ${dark ? 'border-white/10 bg-[#10213b] text-white shadow-black/20 hover:border-[#d9ad4d]/60' : 'border-slate-200/80 bg-white text-[#10213b] shadow-[0_10px_35px_rgba(9,29,58,.06)] hover:border-[#d9ad4d]/70'}`}>
      <div className="relative aspect-[1/1.08] overflow-hidden bg-slate-100">
        <ProductVisual product={product} imageIndex={imageIndex} className="transition-transform duration-700 group-hover:scale-105"/>
        <div className="absolute left-3 top-3 rounded-full border border-white/60 bg-white/90 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#10213b] shadow-sm backdrop-blur">{product.categorie || 'Sélection'}</div>
        <button type="button" aria-label="Ajouter aux favoris" onClick={stop(() => onFavorite(id))} className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full shadow-md backdrop-blur transition ${favorite ? 'bg-[#d9ad4d] text-[#10213b]' : 'bg-white/90 text-slate-600 hover:text-rose-500'}`}><Heart size={17} fill={favorite ? 'currentColor' : 'none'}/></button>
        {images.length > 1 && <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/35 px-2.5 py-1.5 backdrop-blur">{images.slice(0, 5).map((_, i) => <button key={i} type="button" aria-label={`Voir photo ${i + 1}`} onClick={stop(() => setImageIndex(i))} className={`h-1.5 rounded-full transition-all ${i === imageIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/60'}`}/>)}</div>}
        <button type="button" onClick={stop(() => onOpen(product))} className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#10213b] shadow-lg transition hover:scale-110 hover:bg-[#d9ad4d]" aria-label="Voir le produit"><Eye size={18}/></button>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className={`mb-1 text-[10px] font-bold uppercase tracking-[.16em] ${dark ? 'text-[#d9ad4d]' : 'text-[#9a7427]'}`}>{product.marque || product.fournisseur?.nom || 'Boutique partenaire'}</p>
        <h3 className="line-clamp-2 min-h-[44px] text-[15px] font-extrabold leading-snug">{product.nom || 'Produit sans nom'}</h3>
        <div className={`mt-auto flex items-end justify-between gap-2 border-t pt-4 ${dark ? 'border-white/10' : 'border-slate-100'}`}>
          <div className="min-w-0"><p className={`text-[9px] font-bold uppercase tracking-widest ${dark ? 'text-slate-400' : 'text-slate-400'}`}>Prix</p><p className={`mt-1 text-sm font-black sm:text-base ${dark ? 'text-[#f0c96d]' : 'text-[#173b69]'}`}>{formatPrice(product.prix)}</p></div>
          <button type="button" disabled={adding === id} onClick={stop(() => onAdd(product, index))} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-[#d9ad4d] px-3.5 py-2.5 text-xs font-black text-[#10213b] transition hover:bg-[#edc96e] active:scale-95 disabled:opacity-60"><ShoppingBag size={16}/><span>{adding === id ? 'Ajout…' : 'Ajouter'}</span></button>
        </div>
      </div>
    </article>
  );
}

export default function VoirProduits() {
  const navigate = useNavigate();
  const { ajouterAuPanier, nombreArticles = 0 } = usePanier();
  const carouselRef = useRef(null);
  const { token, userId } = useMemo(() => getAuthSession(), []);
  const [produits, setProduits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [categorieActive, setCategorieActive] = useState('toutes');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [chatProduct, setChatProduct] = useState(null);
  const [addingId, setAddingId] = useState('');
  const [notice, setNotice] = useState(null);
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('kanari-boutique-theme') === 'dark'; } catch { return false; } });
  const [favorites, setFavorites] = useState([]);
  const [view, setView] = useState('grid');

  useEffect(() => { try { localStorage.setItem('kanari-boutique-theme', dark ? 'dark' : 'light'); } catch {} }, [dark]);
  const fetchProduits = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`${API_BASE}/api/produits`);
      if (!response.ok) throw new Error('Impossible de charger le catalogue pour le moment.');
      const data = await response.json();
      const list = Array.isArray(data) ? data : Array.isArray(data.data) ? data.data : Array.isArray(data.produits) ? data.produits : [];
      setProduits(list);
    } catch (err) { console.error('Erreur chargement produits :', err); setError(err.message || 'Une erreur est survenue.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchProduits(); }, [fetchProduits]);
  useEffect(() => { if (!notice) return; const t = window.setTimeout(() => setNotice(null), 3000); return () => window.clearTimeout(t); }, [notice]);
  useEffect(() => {
    if (!selectedProduct && !chatProduct) return;
    const onKey = e => { if (e.key === 'Escape') { if (chatProduct) setChatProduct(null); else setSelectedProduct(null); } };
    window.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [selectedProduct, chatProduct]);

  const categories = useMemo(() => ['toutes', ...new Set(produits.map(p => p.categorie).filter(Boolean))], [produits]);
  const featured = useMemo(() => produits.filter(p => p.vedette || p.featured || p.enVedette).slice(0, 8).concat(produits.filter(p => !(p.vedette || p.featured || p.enVedette)).slice(0, Math.max(0, 8 - produits.filter(p => p.vedette || p.featured || p.enVedette).length))), [produits]);
  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr');
    const list = produits.filter(p => (categorieActive === 'toutes' || p.categorie === categorieActive) && (!term || `${p.nom || ''} ${p.categorie || ''} ${p.description || ''} ${p.marque || ''}`.toLocaleLowerCase('fr').includes(term)));
    if (sort === 'price-asc') list.sort((a,b) => Number(a.prix || 0) - Number(b.prix || 0));
    else if (sort === 'price-desc') list.sort((a,b) => Number(b.prix || 0) - Number(a.prix || 0));
    else list.sort((a,b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return list;
  }, [produits, categorieActive, search, sort]);

  const handleAdd = (product, index = 0) => {
    const id = getProductKey(product, index);
    try { setAddingId(id); ajouterAuPanier({ ...product, id: product.id ?? product._id ?? id, quantite: 1 }); setNotice({ type: 'success', text: `${product.nom || 'Produit'} ajouté au panier.` }); }
    catch (err) { console.error(err); setNotice({ type: 'error', text: "Impossible d'ajouter ce produit au panier." }); }
    finally { window.setTimeout(() => setAddingId(''), 500); }
  };
  const openProduct = product => { setSelectedProduct(product); setActiveImage(0); };
  const openChat = product => {
    if (!product?.fournisseurId && !product?.fournisseur?.id) { setNotice({ type: 'error', text: 'Aucun partenaire lié à ce produit pour le moment.' }); return; }
    setChatProduct({ ...product, id: product.id ?? product._id ?? product.produitId, image: getProductImages(product)[0] || '' }); setSelectedProduct(null);
  };
  const scrollFeatured = dir => carouselRef.current?.scrollBy({ left: dir === 'left' ? -330 : 330, behavior: 'smooth' });
  const toggleFavorite = id => setFavorites(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]);
  const surface = dark ? 'bg-[#08172b] text-slate-100' : 'bg-[#f5f6f8] text-[#10213b]';
  const panel = dark ? 'border-white/10 bg-[#10213b]' : 'border-slate-200/80 bg-white';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';

  return (
    <main className={`min-h-screen pb-16 transition-colors duration-300 ${surface}`}>
      <style>{`
        @keyframes kanariRise { from { opacity:0; transform:translateY(18px) } to { opacity:1; transform:translateY(0) } }
        @keyframes kanariGlow { 0%,100% { opacity:.35; transform:scale(1) } 50% { opacity:.7; transform:scale(1.08) } }
        .kanari-rise { animation:kanariRise .55s cubic-bezier(.2,.75,.25,1) both }
        .kanari-glow { animation:kanariGlow 7s ease-in-out infinite }
        .kanari-scroll::-webkit-scrollbar { display:none } .kanari-scroll { scrollbar-width:none }
        @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
      `}</style>

      <header className="relative isolate overflow-hidden bg-[#081a35] text-white">
        <div className="kanari-glow pointer-events-none absolute -right-24 -top-40 h-[26rem] w-[26rem] rounded-full bg-[#d9ad4d]/15 blur-3xl"/>
        <div className="pointer-events-none absolute -bottom-32 left-[34%] h-72 w-72 rounded-full border border-white/10"/>
        <div className="relative mx-auto max-w-[1440px] px-4 pb-12 pt-5 sm:px-7 lg:px-10">
          <nav className="mb-12 flex items-center justify-between gap-3">
            <button onClick={() => navigate('/')} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-4 py-2.5 text-xs font-bold text-blue-100 transition hover:border-[#d9ad4d]/70 hover:text-[#f0c96d]"><ArrowLeft size={16}/> Accueil</button>
            <div className="flex items-center gap-2">
              <button onClick={() => setDark(v => !v)} aria-label={dark ? 'Activer le thème clair' : 'Activer le thème sombre'} title={dark ? 'Mode clair' : 'Mode sombre'} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/[.07] text-[#f0c96d] transition hover:bg-white/15">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
              <button onClick={() => navigate('/panier')} className="relative inline-flex min-h-10 items-center gap-2 rounded-full bg-[#d9ad4d] px-4 py-2.5 text-xs font-black text-[#10213b] shadow-lg transition hover:bg-[#edc96e]"><ShoppingCart size={17}/> <span>Mon panier</span><span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#10213b] px-1 text-[10px] text-white">{nombreArticles}</span></button>
            </div>
          </nav>
          <div className="kanari-rise grid items-center gap-9 lg:grid-cols-[1.1fr_.9fr]">
            <div className="max-w-2xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d9ad4d]/35 bg-[#d9ad4d]/10 px-3.5 py-2 text-[10px] font-black uppercase tracking-[.2em] text-[#f0c96d]"><Sparkles size={14}/> La boutique Kanari</div>
              <h1 className="text-4xl font-black leading-[1.06] tracking-tight sm:text-5xl lg:text-[3.7rem]">Le plaisir de trouver.<br/><span className="text-[#e7c36c]">La simplicité d'acheter.</span></h1>
              <p className="mt-5 max-w-xl text-sm leading-7 text-blue-100/80 sm:text-base">Découvrez une sélection de produits proposés par les commerçants partenaires de Kanari à Niamey. Parcourez, échangez et commandez en toute simplicité.</p>
              <div className="mt-7 flex flex-wrap gap-3"><a href="#catalogue" className="inline-flex items-center gap-2 rounded-xl bg-[#d9ad4d] px-5 py-3.5 text-sm font-black text-[#10213b] shadow-xl transition hover:-translate-y-0.5 hover:bg-[#edc96e]">Explorer la boutique <ArrowRight size={17}/></a><span className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[.06] px-4 py-3 text-xs font-semibold text-blue-100"><ShieldCheck size={16} className="text-[#e7c36c]"/> Commerçants partenaires</span></div>
            </div>
            <div className="relative mx-auto hidden w-full max-w-[490px] lg:block">
              <div className="absolute inset-8 rounded-[2.5rem] bg-[#d9ad4d]/20 blur-3xl"/>
              <div className="relative grid grid-cols-2 gap-3 rounded-[2rem] border border-white/15 bg-white/[.06] p-4 shadow-2xl backdrop-blur">
                <div className="col-span-2 flex min-h-44 flex-col justify-between rounded-[1.5rem] bg-gradient-to-br from-[#f4dfaa] to-[#b88b34] p-5 text-[#10213b]"><div className="flex items-center justify-between"><span className="text-[10px] font-black uppercase tracking-[.2em]">Sélection Kanari</span><Sparkles size={20}/></div><div><p className="text-3xl font-black">Vos envies,</p><p className="text-3xl font-black">à portée de clic.</p></div></div>
                <div className="flex min-h-28 flex-col justify-between rounded-[1.3rem] bg-white/10 p-4"><ShoppingBag className="text-[#e7c36c]" size={25}/><span className="text-xs font-bold">Des produits variés</span></div>
                <div className="flex min-h-28 flex-col justify-between rounded-[1.3rem] bg-white/10 p-4"><MessageCircle className="text-[#e7c36c]" size={25}/><span className="text-xs font-bold">Un échange direct</span></div>
              </div>
            </div>
          </div>
        </div>
        <div className="h-[3px] bg-gradient-to-r from-transparent via-[#d9ad4d] to-transparent"/>
      </header>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-7 lg:px-10">
        <div className={`-mt-5 relative z-10 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border shadow-xl sm:grid-cols-3 ${dark ? 'border-white/10 bg-white/10' : 'border-slate-200 bg-slate-200'}`}>
          {[{icon:ShieldCheck,title:'Partenaires identifiés',desc:'Un réseau de commerçants'},{icon:MessageCircle,title:'Échange facilité',desc:'Contactez le partenaire'},{icon:ShoppingBag,title:'Commande simplifiée',desc:'Retrouvez vos articles'}].map(({icon:Icon,title,desc})=><div key={title} className={`flex items-center gap-3 px-4 py-4 ${dark?'bg-[#10213b]':'bg-white'}`}><span className={`flex h-10 w-10 items-center justify-center rounded-xl ${dark?'bg-[#d9ad4d]/15 text-[#e7c36c]':'bg-[#fbf3df] text-[#9a7427]'}`}><Icon size={19}/></span><div><p className="text-xs font-extrabold">{title}</p><p className={`mt-0.5 text-[10px] ${muted}`}>{desc}</p></div></div>)}
        </div>

        <section id="catalogue" className="pt-12">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-[10px] font-black uppercase tracking-[.22em] text-[#b58b36]">Découvrez nos articles</p><h2 className="text-2xl font-black tracking-tight sm:text-3xl">La boutique <span className="text-[#b58b36]">Kanari</span></h2><p className={`mt-2 text-sm ${muted}`}>Trouvez ce qu'il vous faut parmi les offres de nos partenaires.</p></div><div className={`hidden items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold sm:flex ${panel}`}><Store size={15} className="text-[#b58b36]"/>{produits.length} article{produits.length>1?'s':''} au catalogue</div></div>
          <div className={`rounded-[22px] border p-3 shadow-sm sm:p-4 ${panel}`}>
            <div className="flex flex-col gap-3 md:flex-row">
              <div className="relative flex-1"><Search className={`absolute left-4 top-1/2 -translate-y-1/2 ${muted}`} size={19}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un article, une catégorie…" className={`min-h-[50px] w-full rounded-xl border py-3 pl-11 pr-4 text-sm outline-none transition focus:border-[#b58b36] focus:ring-4 focus:ring-[#d9ad4d]/15 ${dark?'border-white/10 bg-[#091a31] text-white placeholder:text-slate-500':'border-slate-200 bg-slate-50 text-[#10213b] placeholder:text-slate-400'}`}/>{search&&<button onClick={()=>setSearch('')} className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 ${muted}`}><X size={16}/></button>}</div>
              <div className="relative md:w-60"><SlidersHorizontal className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 ${muted}`} size={17}/><select value={sort} onChange={e=>setSort(e.target.value)} className={`min-h-[50px] w-full appearance-none rounded-xl border py-3 pl-11 pr-4 text-sm font-bold outline-none focus:border-[#b58b36] ${dark?'border-white/10 bg-[#091a31] text-white':'border-slate-200 bg-white text-[#10213b]'}`}><option value="recent">Plus récents</option><option value="price-asc">Prix croissant</option><option value="price-desc">Prix décroissant</option></select></div>
            </div>
            {categories.length>1&&<div className="kanari-scroll mt-4 flex gap-2 overflow-x-auto pb-1">{categories.map(cat=><button key={cat} onClick={()=>setCategorieActive(cat)} className={`shrink-0 rounded-full px-4 py-2 text-[11px] font-extrabold transition ${categorieActive===cat?'bg-[#d9ad4d] text-[#10213b] shadow-sm':dark?'bg-white/5 text-slate-300 hover:bg-white/10':'bg-slate-100 text-slate-600 hover:bg-[#fbf3df] hover:text-[#8c6824]'}`}>{cat==='toutes'?'Toutes les catégories':cat}</button>)}</div>}
            <div className={`mt-3 flex items-center justify-between gap-3 border-t pt-3 text-xs ${dark?'border-white/10 text-slate-400':'border-slate-100 text-slate-500'}`}><span>{loading?'Chargement du catalogue…':`${filtered.length} produit${filtered.length>1?'s':''} trouvé${filtered.length>1?'s':''}`}</span><div className="flex items-center gap-1"><button onClick={()=>setView('grid')} aria-label="Vue grille" className={`rounded-lg p-2 ${view==='grid'?'bg-[#d9ad4d] text-[#10213b]':muted}`}><Grid2X2 size={16}/></button><button onClick={()=>setView('list')} aria-label="Vue liste" className={`rounded-lg p-2 ${view==='list'?'bg-[#d9ad4d] text-[#10213b]':muted}`}><ListFilter size={16}/></button></div></div>
          </div>
        </section>

        {notice&&<div role="status" className={`fixed right-4 top-5 z-[100] flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-bold shadow-2xl ${notice.type==='error'?'border-red-200 bg-red-50 text-red-800':'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{notice.type==='error'?<AlertCircle size={19}/>:<CheckCircle2 size={19}/>}<span>{notice.text}</span><button onClick={()=>setNotice(null)}><X size={16}/></button></div>}

        {!loading&&!error&&featured.length>0&&<section className="pt-11"><div className="mb-5 flex items-center justify-between"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d9ad4d]/15 text-[#b58b36]"><Flame size={20}/></span><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-[#b58b36]">À découvrir</p><h2 className="text-xl font-black">Les coups de cœur</h2></div></div><div className="flex gap-2"><button onClick={()=>scrollFeatured('left')} className={`flex h-9 w-9 items-center justify-center rounded-full border ${panel}`} aria-label="Défiler à gauche"><ChevronLeft size={18}/></button><button onClick={()=>scrollFeatured('right')} className={`flex h-9 w-9 items-center justify-center rounded-full border ${panel}`} aria-label="Défiler à droite"><ChevronRight size={18}/></button></div></div><div ref={carouselRef} className="kanari-scroll flex gap-4 overflow-x-auto pb-4">{featured.map((p,i)=><div className="w-[250px] shrink-0 sm:w-[275px]" key={`featured-${getProductKey(p,i)}-${i}`}><ProductCard product={p} index={i} onOpen={openProduct} onAdd={handleAdd} adding={addingId} dark={dark} onFavorite={toggleFavorite} favorite={favorites.includes(getProductKey(p,i))}/></div>)}</div></section>}

        <section className="pt-10"><div className="mb-5 flex items-end justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-[#b58b36]">Tout le catalogue</p><h2 className="mt-1 text-xl font-black">Nos produits</h2></div></div>
          {loading?<div className={`grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 ${view==='list'?'grid-cols-1':''}`}>{Array.from({length:8}).map((_,i)=><div key={i} className={`animate-pulse overflow-hidden rounded-3xl border p-3 ${panel}`}><div className={`aspect-square rounded-2xl ${dark?'bg-white/10':'bg-slate-100'}`}/><div className={`mt-4 h-4 w-3/4 rounded ${dark?'bg-white/10':'bg-slate-100'}`}/><div className={`mt-3 h-8 w-1/2 rounded ${dark?'bg-white/10':'bg-slate-100'}`}/></div>)}</div>
          :error?<div className={`mx-auto max-w-xl rounded-3xl border p-10 text-center ${panel}`}><AlertCircle className="mx-auto text-red-500" size={32}/><h3 className="mt-4 text-lg font-black">Catalogue indisponible</h3><p className={`mt-2 text-sm ${muted}`}>{error}</p><button onClick={fetchProduits} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#d9ad4d] px-5 py-3 text-sm font-black text-[#10213b]"><RefreshCw size={16}/> Réessayer</button></div>
          :filtered.length===0?<div className={`rounded-3xl border px-6 py-14 text-center ${panel}`}><Search className={`mx-auto ${muted}`} size={34}/><h3 className="mt-4 text-lg font-black">Aucun produit trouvé</h3><p className={`mt-2 text-sm ${muted}`}>Essayez un autre mot-clé ou une autre catégorie.</p><button onClick={()=>{setSearch('');setCategorieActive('toutes');}} className="mt-5 rounded-xl bg-[#d9ad4d] px-5 py-3 text-sm font-black text-[#10213b]">Réinitialiser les filtres</button></div>
          :<div className={`grid gap-4 sm:gap-5 ${view==='list'?'grid-cols-1':'grid-cols-2 md:grid-cols-3 xl:grid-cols-4'}`}>{filtered.map((p,i)=><ProductCard key={`${getProductKey(p,i)}-${i}`} product={p} index={i} onOpen={openProduct} onAdd={handleAdd} adding={addingId} dark={dark} onFavorite={toggleFavorite} favorite={favorites.includes(getProductKey(p,i))}/>)}</div>}
        </section>
        <footer className={`mt-16 flex flex-col items-center justify-between gap-3 border-t py-7 text-center sm:flex-row sm:text-left ${dark?'border-white/10':'border-slate-200'}`}><div><p className="text-sm font-black tracking-widest">KANARI <span className="text-[#b58b36]">SERVICE</span></p><p className={`mt-1 text-xs ${muted}`}>Des solutions rapides, fiables et professionnelles.</p></div><p className={`text-[11px] ${muted}`}>© {new Date().getFullYear()} Kanari Service · Niamey, Niger</p></footer>
      </div>

      {selectedProduct&&(()=>{const images=getProductImages(selectedProduct);const current=images[activeImage]||images[0]||'';return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#06152b]/75 p-0 backdrop-blur-md sm:items-center sm:p-5" onMouseDown={e=>e.target===e.currentTarget&&setSelectedProduct(null)}><section role="dialog" aria-modal="true" className={`kanari-rise relative grid max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-t-[28px] shadow-2xl sm:rounded-[28px] md:grid-cols-2 ${dark?'bg-[#10213b] text-white':'bg-white text-[#10213b]'}`}>
        <button onClick={()=>setSelectedProduct(null)} aria-label="Fermer" className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#10213b] shadow-lg transition hover:rotate-90"><X size={19}/></button>
        <div className="p-3 sm:p-5"><div className="relative aspect-square overflow-hidden rounded-[20px] bg-slate-100">{current?<img src={current} alt={selectedProduct.nom||'Produit'} className="h-full w-full object-contain"/>:<div className="flex h-full items-center justify-center text-slate-400"><ImageOff size={42}/></div>}{images.length>1&&<><button onClick={()=>setActiveImage(i=>(i-1+images.length)%images.length)} className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#10213b] shadow"><ChevronLeft/></button><button onClick={()=>setActiveImage(i=>(i+1)%images.length)} className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#10213b] shadow"><ChevronRight/></button><span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">{activeImage+1} / {images.length}</span></>}</div>{images.length>1&&<div className="kanari-scroll mt-3 flex gap-2 overflow-x-auto">{images.map((src,i)=><button key={src} onClick={()=>setActiveImage(i)} className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${activeImage===i?'border-[#d9ad4d]':'border-transparent opacity-70'}`}><img src={src} alt={`Vue ${i+1}`} className="h-full w-full object-cover"/></button>)}</div>}</div>
        <div className="flex flex-col p-5 sm:p-8"><div className="mb-4 flex items-center gap-2"><span className="rounded-full bg-[#d9ad4d]/20 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#a47a26]">{selectedProduct.categorie||'Produit'}</span><span className={`text-[10px] font-semibold ${muted}`}>{selectedProduct.marque||'Boutique partenaire'}</span></div><h2 className="text-2xl font-black leading-tight sm:text-3xl">{selectedProduct.nom||'Produit'}</h2><p className="mt-5 text-2xl font-black text-[#b58b36]">{formatPrice(selectedProduct.prix)}</p>{selectedProduct.description&&<div className={`mt-6 border-t pt-5 ${dark?'border-white/10':'border-slate-100'}`}><h3 className="mb-2 text-xs font-black uppercase tracking-widest">Description</h3><p className={`whitespace-pre-line text-sm leading-7 ${muted}`}>{selectedProduct.description}</p></div>}<div className="mt-auto grid gap-3 pt-8"><button onClick={()=>{handleAdd(selectedProduct);setSelectedProduct(null);}} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#d9ad4d] px-5 py-3.5 text-sm font-black text-[#10213b] shadow-lg transition hover:bg-[#edc96e]"><ShoppingCart size={18}/> Ajouter au panier</button><button onClick={()=>openChat(selectedProduct)} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-5 py-3.5 text-sm font-extrabold transition ${dark?'border-white/15 bg-white/5 hover:bg-white/10':'border-slate-200 bg-slate-50 hover:bg-slate-100'}`}><MessageCircle size={18}/> Contacter le partenaire</button></div></div>
      </section></div>})()}
      <DrawerMessagePartenaire ouvert={Boolean(chatProduct)} onFermer={()=>setChatProduct(null)} produit={chatProduct} token={token} userId={userId}/>
    </main>
  );
}
