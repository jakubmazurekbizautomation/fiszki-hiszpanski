import { createClient } from '@supabase/supabase-js';

export async function POST(request) {
  try {
    console.log('=== SUBMIT API START ===');
    
    // Auth
    const token = request.headers.get('authorization')?.split('Bearer ')[1];
    console.log('1. Token:', token ? 'OK' : 'MISSING');
    
    if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data: { user } } = await supabase.auth.getUser(token);
    console.log('2. User:', user?.id || 'NONE');
    
    if (!user) return Response.json({ error: 'Invalid token' }, { status: 401 });

    const body = await request.json();
    console.log('3. Body received:', body);
    
    const { wordId, correct } = body;
    const isCorrect = correct;
    const userId = user.id;

    console.log('4. Parsed:', { userId, wordId, isCorrect });

    // Pobierz aktualny stan
    console.log('5. Checking existing...');
    const { data: existing, error: fetchError } = await supabase
      .from('user_progress')
      .select('*')
      .eq('user_id', userId)
      .eq('word_id', wordId)
      .single();

    console.log('6. Existing:', existing ? 'FOUND' : 'NOT FOUND');
    if (fetchError && fetchError.code !== 'PGRST116') {
      console.error('6. Fetch error:', fetchError);
    }

    let newLevel, newStreak, nextReview;
    const now = new Date();

    if (!existing) {
      // NOWE SŁÓWKO
      console.log('7. INSERT new word...');
      
      if (isCorrect) {
        newLevel = 1;
        newStreak = 1;
        nextReview = now;
      } else {
        newLevel = 0;
        newStreak = 0;
        nextReview = now;
      }

      const { data: insertData, error: insertError } = await supabase
        .from('user_progress')
        .insert({
          user_id: userId,
          word_id: wordId,
          level: newLevel,
          correct_streak: newStreak,
          total_correct: isCorrect ? 1 : 0,
          total_wrong: isCorrect ? 0 : 1,
          last_reviewed: now.toISOString(),
          next_review: nextReview.toISOString()
        });

      if (insertError) {
        console.error('8. INSERT ERROR:', insertError);
        return Response.json({ error: insertError.message }, { status: 500 });
      }

      console.log('8. INSERT SUCCESS');
      return Response.json({ success: true, newLevel, newStreak, nextReview });
    }

    // AKTUALIZACJA
    console.log('7. UPDATE existing word...');
    
    const currentLevel = existing.level;
    const currentStreak = existing.correct_streak;

    if (isCorrect) {
      newStreak = currentStreak + 1;
      if (currentLevel === 0 && newStreak >= 1) newLevel = 1;
      else if (currentLevel === 1 && newStreak >= 2) newLevel = 2;
      else if (currentLevel === 2 && newStreak >= 3) newLevel = 3;
      else if (currentLevel === 3 && newStreak >= 5) newLevel = 4;
      else newLevel = currentLevel;

      if (newLevel === 1) nextReview = now;
      else if (newLevel === 2) nextReview = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
      else if (newLevel === 3) nextReview = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      else if (newLevel === 4) nextReview = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      else nextReview = now;
    } else {
      newStreak = 0;
      if (currentLevel === 1) newLevel = 0;
      else if (currentLevel === 2) newLevel = 1;
      else if (currentLevel === 3) newLevel = 2;
      else if (currentLevel === 4) newLevel = 3;
      else newLevel = currentLevel;
      nextReview = now;
    }

    const { data: updateData, error: updateError } = await supabase
      .from('user_progress')
      .update({
        level: newLevel,
        correct_streak: newStreak,
        total_correct: existing.total_correct + (isCorrect ? 1 : 0),
        total_wrong: existing.total_wrong + (isCorrect ? 0 : 1),
        last_reviewed: now.toISOString(),
        next_review: nextReview.toISOString()
      })
      .eq('user_id', userId)
      .eq('word_id', wordId);

    if (updateError) {
      console.error('8. UPDATE ERROR:', updateError);
      return Response.json({ error: updateError.message }, { status: 500 });
    }

    console.log('8. UPDATE SUCCESS');
    return Response.json({ success: true, newLevel, newStreak, nextReview });

  } catch (error) {
    console.error('=== CRITICAL ERROR ===', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}