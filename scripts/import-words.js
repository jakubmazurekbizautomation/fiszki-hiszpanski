const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Wczytaj dane z .env.local
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

async function importWords() {
  console.log('🚀 Rozpoczynam import słówek...\n');

  // 1. Wczytaj JSON
  const jsonPath = path.join(__dirname, '..', 'slowka.json');
  const rawData = fs.readFileSync(jsonPath, 'utf8');
  const data = JSON.parse(rawData);

  console.log(`📚 Znaleziono ${data.metadata.total_categories} kategorii`);
  console.log(`📝 Łącznie słówek: ${data.metadata.total_words}\n`);

  // 2. Przygotuj tablicę słówek do wstawienia
  const wordsToInsert = [];

  data.categories.forEach(category => {
    category.words.forEach(word => {
      wordsToInsert.push({
        spanish: word.spanish,
        polish: word.polish,
        category: category.name
      });
    });
  });

  console.log(`✅ Przygotowano ${wordsToInsert.length} słówek do importu\n`);

  // 3. Usuń stare testowe słówka (opcjonalnie)
  console.log('🗑️  Usuwam stare testowe słówka...');
  const { error: deleteError } = await supabase
    .from('words')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000'); // Usuń wszystkie

  if (deleteError) {
    console.error('❌ Błąd usuwania:', deleteError);
  } else {
    console.log('✅ Stare słówka usunięte\n');
  }

  // 4. Dodaj nowe słówka (w partiach po 100)
  console.log('📥 Dodaję nowe słówka do bazy...');
  
  const batchSize = 100;
  let imported = 0;

  for (let i = 0; i < wordsToInsert.length; i += batchSize) {
    const batch = wordsToInsert.slice(i, i + batchSize);
    
    const { error: insertError } = await supabase
      .from('words')
      .insert(batch);

    if (insertError) {
      console.error(`❌ Błąd przy dodawaniu partii ${i}-${i + batch.length}:`, insertError);
      break;
    }

    imported += batch.length;
    process.stdout.write(`\r📊 Postęp: ${imported}/${wordsToInsert.length} słówek`);
  }

  console.log('\n\n🎉 Import zakończony!');
  console.log(`✅ Dodano ${imported} słówek do bazy danych\n`);
}

// Uruchom import
importWords()
  .then(() => {
    console.log('👍 Gotowe! Możesz teraz używać aplikacji.');
    process.exit(0);
  })
  .catch(err => {
    console.error('❌ Błąd podczas importu:', err);
    process.exit(1);
  });