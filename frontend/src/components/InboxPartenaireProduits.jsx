import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { MessageSquare, RefreshCw, Search, CheckCircle2, AlertCircle, Package } from 'lucide-react';
import DrawerMessagePartenaire from './DrawerMessagePartenaire';

const API_BASE_URL = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) ||
  'https://newvision-backend.onrender.com'
)
  .replace(/\/api\/?$/i, '')
  .replace(/\/+$/, '');

function getAuthSession() {
  try {
    const token = localStorage.getItem('token') || '';
    const rawUser = localStorage.getItem('user');
    const user = rawUser ? JSON.parse(rawUser) : null;
    return { token, user, userId: user?.id ?? user?._id ?? null };
  } catch {
    return { token: '', user: null, userId: null };
  }
}

function getImageUrl(image) {
  if (!image) return '';
  const raw = String(image).trim();
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const clean = raw.replace(/^\/+/, '');
  return clean.startsWith('uploads/') ? `${API_BASE_URL}/${clean}` : `${API_BASE_URL}/uploads/${clean}`;
}

export default function InboxPartenaireProduits({ onUnreadChange }) {
  const { token, user, userId } = useMemo(() => getAuthSession(), []);

  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [activeThread, setActiveThread] = useState(null);

  const chargerConversations = useCallback(async () => {
    if (!token) {
      setError('Session partenaire introuvable.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.get(`${API_BASE_URL}/api/messages/conversations-partenaire`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = Array.isArray(data?.data) ? data.data : [];
      setConversations(list);
      if (typeof onUnreadChange === 'function') {
        const total = list.reduce((acc, c) => acc + Number(c.nonLus || 0), 0);
        onUnreadChange(total);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible de charger les messages produits.');
    } finally {
      setLoading(false);
    }
  }, [token, onUnreadChange]);

  useEffect(() => {
    chargerConversations();
  }, [chargerConversations]);

  const totalNonLus = useMemo(
    () => conversations.reduce((acc, c) => acc + Number(c.nonLus || 0), 0),
    [conversations]
  );

  const filtrees = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('fr');
    if (!q) return conversations;
    return conversations.filter((c) => {
      const produitNom = String(c.produit?.nom || '').toLocaleLowerCase('fr');
      const clientNom = String(c.client?.nom || '').toLocaleLowerCase('fr');
      const dernier = String(c.dernierMessage || '').toLocaleLowerCase('fr');
      return produitNom.includes(q) || clientNom.includes(q) || dernier.includes(q);
    });
  }, [conversations, search]);

  const ouvrirFil = (conv) => {
    const clientId = conv.clientId ?? conv.client_id ?? conv.client?.id ?? null;
    setActiveThread({
      clientId,
      client: conv.client || { id: clientId, nom: `Client #${clientId}` },
      produit: {
        id: conv.produitId,
        nom: conv.produit?.nom || `Produit #${conv.produitId}`,
        prix: conv.produit?.prix,
        image: getImageUrl(conv.produit?.image),
        fournisseurUserId: userId,
        fournisseur: { userId },
      },
    });
  };

  return (
    <section className="rounded-3xl border border-slate-800 bg-[#0d131f] p-5 text-white shadow-xl sm:p-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
            <MessageSquare size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black">Messages produits (clients)</h2>
              {totalNonLus > 0 && (
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-black text-[#061A3A]">
                  {totalNonLus} non lu{totalNonLus > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Questions directes liées à vos fiches produits, sans passer par les réservations.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={chargerConversations}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </div>

      {/* Recherche */}
      <div className="relative mt-4">
        <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrer par produit, client ou message..."
          className="w-full rounded-xl border border-slate-800 bg-[#070b12] py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
        />
      </div>

      {/* États */}
      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      )}

      {loading && conversations.length === 0 ? (
        <p className="py-10 text-center text-xs text-slate-400">Chargement des discussions...</p>
      ) : filtrees.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-800 p-8 text-center">
          <Package size={32} className="mx-auto text-slate-600" />
          <p className="mt-3 text-sm font-bold text-slate-300">Aucune question produit pour le moment</p>
          <p className="mt-1 text-xs text-slate-500">
            Lorsqu’un client clique sur « Message partenaire » sur un produit, le fil apparaîtra ici.
          </p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-slate-800/80">
          {filtrees.map((conv) => {
            const hasUnread = Number(conv.nonLus || 0) > 0;
            return (
              <button
                key={`${conv.produitId}-${conv.clientId}`}
                type="button"
                onClick={() => ouvrirFil(conv)}
                className="flex w-full items-center gap-3.5 py-3.5 text-left transition hover:bg-white/[0.03] px-2 rounded-xl"
              >
                {conv.produit?.image ? (
                  <img
                    src={getImageUrl(conv.produit.image)}
                    alt={conv.produit?.nom || 'Produit'}
                    className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400">
                    <Package size={20} />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-extrabold text-white">
                      {conv.produit?.nom || `Produit #${conv.produitId}`}
                    </p>
                    {hasUnread ? (
                      <span className="shrink-0 rounded-full bg-indigo-500 px-2 py-0.5 text-[10px] font-black text-white">
                        {conv.nonLus}
                      </span>
                    ) : (
                      <CheckCircle2 size={15} className="shrink-0 text-emerald-400/80" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-indigo-300">
                    {conv.client?.nom || `Client #${conv.clientId}`}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-400">{conv.dernierMessage}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Réutilisation du même tiroir pour répondre */}
      <DrawerMessagePartenaire
        ouvert={Boolean(activeThread)}
        onFermer={() => {
          setActiveThread(null);
          chargerConversations();
        }}
        produit={activeThread?.produit || null}
        token={token}
        user={user}
        userId={userId}
        clientId={activeThread?.clientId || null}
        interlocuteur={activeThread?.client || null}
      />
    </section>
  );
}