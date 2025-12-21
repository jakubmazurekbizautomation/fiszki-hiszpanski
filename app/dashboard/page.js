'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
  checkUser();
}, []);

// Odświeżaj gdy użytkownik wraca na dashboard
useEffect(() => {
  const handleFocus = () => {
    if (user) {
      loadStats(user.id);
    }
  };
  
  window.addEventListener('focus', handleFocus);
  return () => window.removeEventListener('focus', handleFocus);
}, [user]);

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      router.push('/login');
      return;
    }

    setUser(user);
    await loadStats(user.id);
    setLoading(false);
  };

  const loadStats = async (userId) => {
    // Pobierz statystyki użytkownika
    const { data, error } = await supabase
      .from('user_progress')
      .select('level')
      .eq('user_id', userId);

    if (error) {
      console.error('Błąd ładowania statystyk:', error);
      return;
    }

    // Policz słówka na każdym poziomie
    const levels = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    data.forEach(item => {
      levels[item.level]++;
    });

    const total = data.length;
    const mastered = levels[4]; // Level 4 = opanowane

    setStats({ levels, total, mastered });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const startSession = () => {
    router.push('/session');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-600">Ładowanie...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800">
            🇪🇸 Twój Dashboard
          </h1>
          
          <div className="flex gap-2">
            <button
              onClick={() => user && loadStats(user.id)}
              className="px-4 py-2 text-sm bg-white text-indigo-600 hover:bg-indigo-50 rounded-lg transition font-semibold"
            >
              🔄 Odśwież
            </button>
            <button
              onClick={handleLogout}
              className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-white rounded-lg transition"
            >
              Wyloguj się
            </button>
          </div>
        </div>

        {/* Statystyki */}
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">
            📊 Twoje Statystyki
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg">
              <p className="text-sm text-gray-600">Wszystkie słówka</p>
              <p className="text-3xl font-bold text-blue-600">
                {stats?.total || 0}
              </p>
            </div>

            <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg">
              <p className="text-sm text-gray-600">Opanowane</p>
              <p className="text-3xl font-bold text-green-600">
                {stats?.mastered || 0}
              </p>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-4 rounded-lg col-span-2 md:col-span-1">
              <p className="text-sm text-gray-600">Postęp</p>
              <p className="text-3xl font-bold text-purple-600">
                {stats?.total > 0 
                  ? Math.round((stats.mastered / stats.total) * 100) 
                  : 0}%
              </p>
            </div>
          </div>

          {/* Poziomy */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-700 mb-3">Poziomy:</p>
            
            {[
              { level: 0, name: 'Nowe', color: 'bg-gray-200' },
              { level: 1, name: 'Rozpoznaję', color: 'bg-yellow-200' },
              { level: 2, name: 'Pamiętam', color: 'bg-orange-200' },
              { level: 3, name: 'Znam dobrze', color: 'bg-blue-200' },
              { level: 4, name: 'Opanowane', color: 'bg-green-200' },
            ].map(({ level, name, color }) => (
              <div key={level} className="flex items-center gap-3">
                <div className={`w-4 h-4 rounded-full ${color}`}></div>
                <span className="text-sm text-gray-600 flex-1">{name}</span>
                <span className="text-sm font-semibold text-gray-800">
                  {stats?.levels[level] || 0}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Przycisk Start */}
        <button
          onClick={startSession}
          className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white py-4 rounded-2xl font-bold text-lg shadow-lg hover:shadow-xl hover:scale-105 transition transform"
        >
          🚀 Rozpocznij Sesję (10 słówek)
        </button>

        {/* Info */}
        <p className="text-center text-gray-600 text-sm mt-4">
          {stats?.total === 0 
            ? 'Kliknij "Rozpocznij sesję" aby zobaczyć pierwsze słówka!' 
            : 'Gotowy na naukę? Czas powtórzyć słówka!'}
        </p>
      </div>
    </div>
  );
}