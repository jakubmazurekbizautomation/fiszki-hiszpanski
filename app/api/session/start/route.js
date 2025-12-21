import { createClient } from '@supabase/supabase-js';

export async function POST(request) {
  try {
    // 🔐 Auth - pobierz userId z tokena
    const token = request.headers.get('authorization')?.split('Bearer ')[1];
    if (!token) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) return Response.json({ error: 'Invalid token' }, { status: 401 });

    const userId = user.id;
    let selectedWords = [];

    // 1️⃣ ZALEGŁE (max 5)
    const { data: overdue } = await supabase
      .from('user_progress')
      .select('word_id, words(id, spanish, polish), level')
      .eq('user_id', userId)
      .lte('next_review', new Date().toISOString())
      .order('next_review', { ascending: true })
      .limit(5);

    if (overdue) selectedWords = overdue;

    // 2️⃣ NOWE (max 3) - używa funkcji RPC
    if (selectedWords.length < 10) {
      const { data: newWords } = await supabase.rpc('get_new_words', {
        p_user_id: userId,
        p_limit: Math.min(7, 10 - selectedWords.length)
      });

      if (newWords) {
        newWords.forEach(w => {
          selectedWords.push({
            word_id: w.id,
            words: w,
            level: 0,
            isNew: true
          });
        });
      }
    }

    // 3️⃣ SŁABE (level 1-2)
    if (selectedWords.length < 10) {
      const excludeIds = selectedWords.map(w => w.word_id);
      let query = supabase
        .from('user_progress')
        .select('word_id, words(id, spanish, polish), level')
        .eq('user_id', userId)
        .in('level', [1, 2])
        .order('level', { ascending: true })
        .limit(10 - selectedWords.length);

      if (excludeIds.length > 0) {
        query = query.not('word_id', 'in', `(${excludeIds.join(',')})`);
      }

      const { data: weak } = await query;
      if (weak) selectedWords.push(...weak);
    }

    // 4️⃣ FALLBACK (level 3-4)
    if (selectedWords.length < 10) {
      const excludeIds = selectedWords.map(w => w.word_id);
      let query = supabase
        .from('user_progress')
        .select('word_id, words(id, spanish, polish), level')
        .eq('user_id', userId)
        .in('level', [3, 4])
        .limit(10 - selectedWords.length);

      if (excludeIds.length > 0) {
        query = query.not('word_id', 'in', `(${excludeIds.join(',')})`);
      }

      const { data: fallback } = await query;
      if (fallback) selectedWords.push(...fallback);
    }

    // Formatuj odpowiedź
    const session = selectedWords.map(item => ({
      wordId: item.words.id,
      spanish: item.words.spanish,
      polish: item.words.polish,
      level: item.level || 0,
      isNew: item.isNew || false
    }));
        // DEBUG
    console.log('🔍 DEBUG SESSION:');
    console.log('User ID:', userId);
    console.log('Total words found:', session.length);
    console.log('Words:', session.map(w => w.spanish).join(', '));

    // Jeśli mamy mniej niż 10, dobierz losowe słówka
    if (session.length < 10) {
      const existingIds = session.map(w => w.wordId);
      
      const { data: randomWords } = await supabase
        .from('words')
        .select('id, spanish, polish, category')
        .not('id', 'in', `(${existingIds.join(',')})`)
        .limit(10 - session.length);
      
      if (randomWords) {
        randomWords.forEach(w => {
          session.push({
            wordId: w.id,
            spanish: w.spanish,
            polish: w.polish,
            category: w.category,
            level: 0,
            isNew: true
          });
        });
      }
    }

    console.log('🔍 DEBUG SESSION:');
    console.log('User ID:', userId);
    console.log('Total words found:', session.length);
    console.log('Words:', session.map(w => w.spanish).join(', '));

    return Response.json({
      words: session
    });
    

  } catch (error) {
    console.error('Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}