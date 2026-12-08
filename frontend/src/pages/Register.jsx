
import React from 'react';
import { useNavigate } from 'react-router-dom';

const profiles = [
  {
    icon: '👤',
    title: 'Client',
    description: 'Réservez des prestations et commandez des produits.',
    route: '/register-utilisateur',
    type: 'client',
  },
  {
    icon: '⚡',
    title: 'Prestataire',
    description: 'Proposez vos compétences et réalisez des interventions.',
    route: '/register-prestataire',
    type: 'professional',
  },
  {
    icon: '🤝',
    title: 'Partenaire',
    description: 'Rejoignez le réseau professionnel de Kanari.',
    route: '/register-prestataire',
    type: 'professional',
  },
  {
    icon: '📦',
    title: 'Fournisseur',
    description: 'Proposez vos produits et ressources.',
    route: '/register-prestataire',
    type: 'professional',
  },
  {
    icon: '🛍️',
    title: 'Commerçant',
    description: 'Présentez votre boutique et vendez vos articles.',
    route: '/register-prestataire',
    type: 'professional',
  },
  {
    icon: '🛡️',
    title: 'Agent / Stagiaire',
    description: 'Participez aux activités et au développement de Kanari.',
    route: '/register-prestataire',
    type: 'professional',
  },
];

export default function Register() {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-[#f5f7fa] text-[#10233f]">
      <div className="absolute inset-x-0 top-0 h-80 bg-[#071a33]" />

      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        <header className="mb-10 flex flex-col items-center text-center">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#d5b66a]/50 bg-[#102b4d] shadow-xl">
            <span className="text-4xl font-black text-[#d8b86a]">K</span>
          </div>

          <p className="mb-2 text-xs font-bold uppercase tracking-[0.3em] text-[#d8b86a]">
            Kanari Service
          </p>

          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            Rejoignez notre réseau
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
            Un seul espace pour accéder aux services, développer votre activité
            et collaborer avec des professionnels.
          </p>
        </header>

        <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/10 sm:p-9">
          <div className="mb-7 flex flex-col gap-2 text-center sm:text-left">
            <h2 className="text-xl font-extrabold text-[#10233f]">
              Choisissez votre profil
            </h2>
            <p className="text-sm text-slate-500">
              Sélectionnez le profil correspondant à votre activité.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {profiles.map((profile) => (
              <button
                key={profile.title}
                type="button"
                onClick={() => navigate(profile.route)}
                className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition duration-200 hover:-translate-y-1 hover:border-[#c5a45b] hover:bg-[#fffdf7] hover:shadow-xl hover:shadow-[#b99b55]/10 focus:outline-none focus:ring-2 focus:ring-[#c5a45b]"
              >
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf2f8] text-3xl transition group-hover:bg-[#f7edcf]">
                    {profile.icon}
                  </div>
                  <span className="text-xl text-slate-300 transition group-hover:translate-x-1 group-hover:text-[#b59448]">
                    →
                  </span>
                </div>

                <h3 className="text-base font-extrabold text-[#10233f]">
                  {profile.title}
                </h3>

                <p className="mt-2 min-h-10 text-sm leading-5 text-slate-500">
                  {profile.description}
                </p>

                <div className="mt-5 border-t border-slate-100 pt-4 text-xs font-bold uppercase tracking-wider text-[#a4853e]">
                  Continuer l'inscription
                </div>
              </button>
            ))}
          </div>

          <div className="mt-8 rounded-2xl bg-[#f5f7fa] p-5 text-center">
            <p className="text-sm text-slate-600">
              Vous possédez déjà un compte Kanari ?
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="mt-2 font-bold text-[#a4853e] underline decoration-[#d8b86a] underline-offset-4 hover:text-[#10233f]"
            >
              Connectez-vous à votre espace
            </button>
          </div>
        </section>

        <footer className="mt-8 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Kanari Service — Des solutions rapides,
          fiables et professionnelles.
        </footer>
      </div>
    </main>
  );
}
