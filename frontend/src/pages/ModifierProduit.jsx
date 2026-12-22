import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const API_BASE = (
  import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com'
)
  .replace(/\/api\/?$/i, '')
  .replace(/\/+$/, '');

function getImageUrl(image) {
  if (!image) return '/backgrounds/default.jpg';
  const raw = String(image).trim();
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const cleanPath = raw.replace(/^\/+/, '');
  if (cleanPath.startsWith('uploads/')) {
    return `${API_BASE}/${cleanPath}`;
  }
  return `${API_BASE}/uploads/${cleanPath}`;
}

export default function ModifierProduit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem('token') || '';

  const [form, setForm] = useState({
    nom: '',
    description: '',
    prix: '',
    serviceId: '',
    image: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null); // { type: 'ok' | 'err', text: string }

  useEffect(() => {
    let active = true;

    const fetchProduit = async () => {
      setLoading(true);
      setStatus(null);
      try {
        const res = await fetch(`${API_BASE}/api/produits/${encodeURIComponent(id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) {
          throw new Error('Produit introuvable.');
        }
        const data = await res.json();
        const p = data?.data ?? data;

        if (!active || !p) return;
        setForm({
          nom: p.nom ?? '',
          description: p.description ?? '',
          prix: p.prix ?? '',
          serviceId: p.serviceId ?? '',
          image: p.image ?? '',
        });
      } catch (err) {
        if (active) {
          setStatus({ type: 'err', text: err.message || 'Produit introuvable.' });
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (id) fetchProduit();
    return () => {
      active = false;
    };
  }, [id, token]);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (status) setStatus(null);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setStatus({ type: 'err', text: 'Veuillez sélectionner une image valide.' });
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatus({ type: 'err', text: "L'image ne doit pas dépasser 5 Mo." });
      e.target.value = '';
      return;
    }
    setStatus(null);
    setImageFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const prixNum = Number(form.prix);
    if (!form.nom.trim() || !Number.isFinite(prixNum) || prixNum <= 0) {
      setStatus({ type: 'err', text: 'Indiquez un nom et un prix positif valide.' });
      return;
    }

    setSaving(true);
    setStatus(null);

    try {
      const payload = new FormData();
      payload.append('nom', form.nom.trim());
      payload.append('description', (form.description || '').trim());
      payload.append('prix', String(prixNum));
      if (form.serviceId !== '' && form.serviceId !== null) {
        payload.append('serviceId', String(form.serviceId));
      }
      if (imageFile) {
        payload.append('image', imageFile);
      }

      const res = await fetch(`${API_BASE}/api/produits/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: payload,
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.message || 'Échec de la modification.');
      }

      setStatus({ type: 'ok', text: 'Produit modifié !' });
      setTimeout(() => navigate('/dashboard-fournisseur'), 1200);
    } catch (err) {
      setStatus({ type: 'err', text: err.message || 'Échec de la modification.' });
    } finally {
      setSaving(false);
    }
  };

  const imageSrc = previewUrl || getImageUrl(form.image);

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-800 via-indigo-900 to-blue-950 p-6 text-white sm:p-8">
      <div className="mx-auto max-w-xl">
        <h1 className="mb-6 text-3xl font-bold">Modifier le Produit</h1>

        {status && (
          <div
            role="status"
            className={`mb-5 rounded-lg border px-4 py-3 text-center text-sm font-semibold ${
              status.type === 'ok'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {status.type === 'ok' ? '✅ ' : '❌ '}
            {status.text}
          </div>
        )}

        {loading ? (
          <div className="rounded-lg bg-indigo-900/70 p-6 text-center text-sm text-indigo-200">
            Chargement du produit...
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-lg bg-indigo-800 p-6 shadow-md"
          >
            <input
              name="nom"
              placeholder="Nom du produit"
              value={form.nom}
              onChange={handleChange}
              required
              className="w-full rounded bg-indigo-700 p-2.5 text-white outline-none focus:ring-2 focus:ring-amber-400"
            />

            <textarea
              name="description"
              placeholder="Description"
              rows={4}
              value={form.description}
              onChange={handleChange}
              className="w-full rounded bg-indigo-700 p-2.5 text-white outline-none focus:ring-2 focus:ring-amber-400"
            />

            <input
              name="prix"
              type="number"
              min="1"
              step="1"
              placeholder="Prix en FCFA"
              value={form.prix}
              onChange={handleChange}
              required
              className="w-full rounded bg-indigo-700 p-2.5 text-white outline-none focus:ring-2 focus:ring-amber-400"
            />

            <input
              name="serviceId"
              placeholder="ID du service"
              value={form.serviceId}
              onChange={handleChange}
              className="w-full rounded bg-indigo-700 p-2.5 text-white outline-none focus:ring-2 focus:ring-amber-400"
            />

            <div className="space-y-2">
              <label className="block text-sm text-indigo-200">
                {previewUrl ? 'Nouvelle image sélectionnée :' : 'Image actuelle :'}
              </label>
              <img
                src={imageSrc}
                alt={form.nom || 'Produit'}
                className="h-44 w-full rounded object-cover bg-indigo-950"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/backgrounds/default.jpg';
                }}
              />
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="w-full rounded bg-indigo-700 p-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded bg-indigo-600 py-2.5 font-bold transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer les modifications'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}