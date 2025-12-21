'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function SessionPage() {
  const [user, setUser] = useState(null);
  const [words, setWords] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [feedback, setFeedback] = useState(null); // null | 'correct' | 'wrong'
  const [sessionResults, setSessionResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showSummary, setShowSummary] = useState(false);
  const router = useRouter();

  useEffect(() => {
    initSession();
  }, []);



  // DODAJ TO ↓↓↓
  useEffect(() => {
    const handleKeyPress = (e) => {
      // Nie reaguj gdy pokazane podsumowanie
      if (showSummary) return;
      
      // ESC = Nie wiem (tylko gdy czekamy na odpowiedź)
      if (e.key === 'Escape' && feedback === null && words[currentIndex]) {
        handleSkip();
      }
      
      // ENTER = Następne słówko (tylko gdy pokazany feedback)
      if (e.key === 'Enter' && feedback !== null) {
        nextWord();
      }
    };
    
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [feedback, showSummary, currentIndex, words]);

  
  const initSession = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      router.push('/login');
      return;
    }

    setUser(user);
    await loadSession(user);
    setLoading(false);
  };

  const loadSession = async (user) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch('/api/session/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Błąd ładowania sesji');

      const data = await response.json();
      setWords(data.words);
    } catch (error) {
      console.error('Błąd ładowania sesji:', error);
      alert('Nie udało się załadować sesji. Spróbuj ponownie.');
      router.push('/dashboard');
    }
  };

  const checkAnswer = () => {
    const currentWord = words[currentIndex];
    
    // Funkcja normalizacji (usuwa polskie znaki)
    const normalize = (text) => {
      return text
        .toLowerCase()
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, ''); // Usuwa akcenty
    };

    // Sprawdź czy słówko ma wiele tłumaczeń (oddzielone przecinkiem)
    const possibleAnswers = currentWord.polish.split(',').map(answer => normalize(answer));
    const userInput = normalize(userAnswer);

    // Walidacja - akceptuj KAŻDE z możliwych tłumaczeń
    const isCorrect = possibleAnswers.includes(userInput);

    setFeedback(isCorrect ? 'correct' : 'wrong');

    // Zapisz wynik
    const newResult = {
      word: currentWord,
      userAnswer: userAnswer || '(pominięto)',
      correct: isCorrect
    };

    setSessionResults([...sessionResults, newResult]);

    // Wyślij wynik do backendu
    submitAnswer(currentWord.wordId, isCorrect);
  };

  const submitAnswer = async (wordId, isCorrect) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const response = await fetch('/api/session/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          wordId: wordId,
          correct: isCorrect
        })
      });

      const result = await response.json();

      if (!response.ok) {
        console.error('❌ Błąd API:', result);
      }
    } catch (error) {
      console.error('❌ Błąd zapisywania wyniku:', error);
    }
  };

  const handleSkip = () => {
    const currentWord = words[currentIndex];
    
    // Jeśli nie ma słówka (koniec sesji), nic nie rób
    if (!currentWord) return;
    
    setFeedback('wrong');
    
    const newResult = {
      word: currentWord,
      userAnswer: '(pominięto)',
      correct: false
    };
    
    setSessionResults([...sessionResults, newResult]);
    submitAnswer(currentWord.wordId, false);
  };

  const nextWord = () => {
    setFeedback(null);
    setUserAnswer('');

    if (currentIndex < words.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      setShowSummary(true);
    }
  };

  const goToDashboard = () => {
    router.push('/dashboard');
  };

  const startNewSession = () => {
    window.location.href = '/session';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Ładowanie sesji...</p>
        </div>
      </div>
    );
  }

  if (!words || words.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md text-center">
          <p className="text-xl font-semibold text-gray-800 mb-4">
            🎉 Gratulacje!
          </p>
          <p className="text-gray-600 mb-6">
            Nie masz słówek do powtórki. Wszystko opanowane!
          </p>
          <button
            onClick={goToDashboard}
            className="w-full bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition"
          >
            Wróć do Dashboard
          </button>
        </div>
      </div>
    );
  }

  // PODSUMOWANIE SESJI
  if (showSummary) {
    const correctCount = sessionResults.filter(r => r.correct).length;
    const totalCount = sessionResults.length;
    const percentage = Math.round((correctCount / totalCount) * 100);

    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-2xl w-full">
          <h1 className="text-3xl font-bold text-center mb-6 text-gray-800">
            🎉 Sesja Zakończona!
          </h1>

          <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-6 rounded-xl mb-6 text-center">
            <p className="text-gray-600 mb-2">Twój wynik:</p>
            <p className="text-5xl font-bold text-indigo-600 mb-2">
              {correctCount}/{totalCount}
            </p>
            <p className="text-xl text-gray-700">
              {percentage}% poprawnych odpowiedzi
            </p>
          </div>

          <div className="space-y-2 mb-6 max-h-64 overflow-y-auto">
            {sessionResults.map((result, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-lg flex items-center justify-between ${
                  result.correct ? 'bg-green-50' : 'bg-red-50'
                }`}
              >
                <div>
                  <p className="font-semibold text-gray-800">
                    {result.word.spanish}
                  </p>
                  <p className="text-sm text-gray-600">
                    Poprawna: {result.word.polish}
                    {!result.correct && (
                      <span className="text-red-600 ml-2">
                        (Twoja: {result.userAnswer})
                      </span>
                    )}
                  </p>
                </div>
                <span className="text-2xl">
                  {result.correct ? '✅' : '❌'}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <button
              onClick={startNewSession}
              className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white py-3 rounded-lg font-semibold hover:shadow-lg transition"
            >
              🔄 Kolejna Sesja
            </button>
            <button
              onClick={goToDashboard}
              className="w-full bg-gray-100 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-200 transition"
            >
              📊 Wróć do Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // EKRAN NAUKI
  const currentWord = words[currentIndex];
  const progress = ((currentIndex + 1) / words.length) * 100;

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-2xl mx-auto">
        {/* Pasek postępu */}
        <div className="mb-6">
          <div className="flex justify-between text-sm text-gray-600 mb-2">
            <span>Postęp sesji</span>
            <span>{currentIndex + 1} / {words.length}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-gradient-to-r from-indigo-600 to-purple-600 h-3 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>

        {/* Karta słówka */}
        <div className="bg-white rounded-2xl shadow-xl p-8 mb-6">
          {/* Słówko po hiszpańsku */}
          <div className="text-center mb-8">
            <p className="text-sm text-gray-500 mb-2">Przetłumacz na polski:</p>
            <h2 className="text-5xl font-bold text-indigo-600 mb-4">
              {currentWord.spanish}
            </h2>
            {currentWord.category && (
              <span className="inline-block bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-sm">
                {currentWord.category}
              </span>
            )}
          </div>

          {/* Input odpowiedzi */}
          {feedback === null ? (
            <div>
              <input
                type="text"
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && userAnswer && checkAnswer()}
                placeholder="Wpisz tłumaczenie..."
                className="w-full px-6 py-4 text-xl text-gray-800 border-2 border-gray-300 rounded-xl focus:border-indigo-500 focus:outline-none mb-4"
                autoFocus
              />
              <div className="space-y-3">
                <button
                  onClick={checkAnswer}
                  disabled={!userAnswer.trim()}
                  className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition"
                >
                  Sprawdź
                </button>
                
                <button
                  onClick={handleSkip}
                  className="w-full bg-gray-100 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-200 transition"
                >
                  🤷 Nie wiem - pokaż odpowiedź
                </button>
              </div>
            </div>
          ) : (
            // Feedback (poprawna/błędna)
            <div className={`p-6 rounded-xl ${
              feedback === 'correct' ? 'bg-green-50' : 'bg-red-50'
            }`}>
              <div className="text-center mb-4">
                <span className="text-6xl">
                  {feedback === 'correct' ? '✅' : '❌'}
                </span>
                <p className={`text-2xl font-bold mt-4 ${
                  feedback === 'correct' ? 'text-green-600' : 'text-red-600'
                }`}>
                  {feedback === 'correct' ? 'Brawo!' : 'Niepoprawnie'}
                </p>
              </div>

              {feedback === 'wrong' && (
                <div className="text-center mb-4">
                  <p className="text-gray-600">Twoja odpowiedź:</p>
                  <p className="text-xl text-red-600 font-semibold">{userAnswer || '(pominięto)'}</p>
                  <p className="text-gray-600 mt-3">Poprawna odpowiedź:</p>
                  <p className="text-xl text-green-600 font-semibold">{currentWord.polish}</p>
                </div>
              )}

              <button
                onClick={nextWord}
                className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-indigo-700 transition"
              >
                {currentIndex < words.length - 1 ? 'Następne słówko →' : 'Zobacz wynik'}
              </button>
            </div>
          )}
        </div>

        {/* Przycisk powrotu */}
        <button
          onClick={goToDashboard}
          className="w-full text-gray-600 hover:text-gray-800 text-sm"
        >
          ← Wróć do Dashboard
        </button>
      </div>
    </div>
  );
}