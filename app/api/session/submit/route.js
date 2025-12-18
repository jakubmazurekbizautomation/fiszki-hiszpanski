import { createClient } from '@supabase/supabase-js';

export async function POST(request) {
  try {
    // 🔐 Auth
    const token = request.headers.get('authorization')?.split('Bearer ')[1];
    if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) return Response.json({ error: 'Invalid token' }, { status: 401 });

    const { wordId, isCorrect } = await request.json();
    const userId = user.id;

    // Pobierz aktualny stan
    const { data: existing } = await supabase
      .from('user_progress')
      .select('*')
      .eq('user_id', userId)
      .eq('word_id', wordId)
      .single();

    let newLevel, newStreak, nextReview;
    const now = new Date();

    if (!existing) {
      // 🆕 NOWE SŁÓWKO
      if (isCorrect) {
        newLevel = 1;
        newStreak = 1;
        nextReview = now;
      } else {
        newLevel = 0;
        newStreak = 0;
        nextReview = now;
      }

      await supabase.from('user_progress').insert({
        user_id: userId,
        word_id: wordId,
        level: newLevel,
        correct_streak: newStreak,
        total_correct: isCorrect ? 1 : 0,
        total_wrong: isCorrect ? 0 : 1,
        last_reviewed: now.toISOString(),
        next_review: nextReview.toISOString()
      });

      return Response.json({ success: true, newLevel, newStreak, nextReview });
    }

    // 📊 AKTUALIZACJA
    const currentLevel = existing.level;
    const currentStreak = existing.correct_streak;

    if (isCorrect) {
      // ✅ POPRAWNA
      newStreak = currentStreak + 1;

      // Awans poziomów
      if (currentLevel === 0 && newStreak >= 1) newLevel = 1;
      else if (currentLevel === 1 && newStreak >= 2) newLevel = 2;
      else if (currentLevel === 2 && newStreak >= 3) newLevel = 3;
      else if (currentLevel === 3 && newStreak >= 5) newLevel = 4;
      else newLevel = currentLevel;

      // next_review
      if (newLevel === 1) nextReview = now;
      else if (newLevel === 2) nextReview = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
      else if (newLevel === 3) nextReview = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      else if (newLevel === 4) nextReview = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      else nextReview = now;

    } else {
      // ❌ BŁĘDNA
      newStreak = 0;

      // Degradacja
      if (currentLevel === 1) newLevel = 0;
      else if (currentLevel === 2) newLevel = 1;
      else if (currentLevel === 3) newLevel = 2;
      else if (currentLevel === 4) newLevel = 3;
      else newLevel = currentLevel;

      nextReview = now;
    }

    await supabase.from('user_progress').update({
      level: newLevel,
      correct_streak: newStreak,
      total_correct: existing.total_correct + (isCorrect ? 1 : 0),
      total_wrong: existing.total_wrong + (isCorrect ? 0 : 1),
      last_reviewed: now.toISOString(),
      next_review: nextReview.toISOString()
    })
    .eq('user_id', userId)
    .eq('word_id', wordId);

    return Response.json({ success: true, newLevel, newStreak, nextReview });

  } catch (error) {
    console.error('Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}