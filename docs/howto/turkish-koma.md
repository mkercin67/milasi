# Türk müziği koma işaretleri / Turkish koma signs

## Türkçe
1. Ayarlar satırında **Türk müziği araçları** kutusunu işaretleyin (varsayılan kapalıdır; seçim tarayıcıda hatırlanır).
2. Bir nota ya da nota aralığı seçin, notalar çubuğundaki **Koma:** düğmelerinden birine basın: koma (1), bakiye (4), küçük mücenneb (5), büyük mücenneb (8); her biri diyez ve bemol.
3. **Ctrl+Shift+Yukarı / Aşağı** seçili notanın işaretini bir basamak değiştirir (sıra: ♮, koma, bakiye, ♯, küçük mücenneb, büyük mücenneb, çift diyez).
4. Türk müziğinde olağan ♯ **bakiye diyezdir** (4 koma), olağan ♭ **küçük mücenneb bemoldür** (5 koma). Programın düz ♯ ve ♭ işaretleri Batı değerinde (yarım ses) kalır; Türk değeri için bu iki düğmeyi kullanın.
5. Kutu kapalıyken koma içeren bir dosya yine doğru görünür ve çalınır; yalnızca düzenleme araçları gizlenir.
6. Not adlarında koma sayısı adın yanında görünür (örnek: Mi+4).
7. **Makam donanımı:** "Anahtar" penceresinde (Türk müziği araçları açıkken) **Makam donanımı** listesinden Rast seçilir: Sol perdesinde Si koma bemol ve Fa diyez donanıma yazılır, nota girişi ve çalma bunu kullanır. Dönüştüren (transpoze eden) partilerde donanım yok sayılır. MusicXML dosyasında çeyrek ton (±0,5) donanımı bir koma olarak okunur ve raporda belirtilir.
8. **Türk akordu (AEU):** "Eser bilgileri" penceresinde (Türk müziği araçları açıkken) **Türk müziği akordu (AEU)** kutusunu işaretlerseniz düz ♯ 4 koma, düz ♭ 5 koma olarak duyulur (kapalıyken yarım ses). Yalnızca ses değişir; işaretler ve notalar aynı kalır. Ayar eserle birlikte kaydedilir. Koma işareti olan bir dosyayı içe aktarırken rapor bunu hatırlatır; ayar kendiliğinden açılmaz.

Çalma: hem yerleşik hem SoundFont sesleri koma perdelerini çalar (SoundFont'ta aynı anda en çok 8 koma notası; fazlası en yakın yarım sesle). MIDI dosyasına koma perdeleri "pitch bend" olarak yazılır; aynı parçada aynı anda duyulan koma notaları tek bend'i paylaşır.

## English
1. Tick **Turkish music tools** in the settings row (off by default; remembered in the browser).
2. Select a note or a range and press one of the **Koma:** buttons: koma (1), bakiye (4), küçük mücenneb (5), büyük mücenneb (8), each as sharp and flat.
3. **Ctrl+Shift+Up / Down** moves the sign of the selected notes one step (order: natural, koma, bakiye, sharp, küçük mücenneb, büyük mücenneb, double sharp).
4. In Turkish music the usual-looking sharp is the **bakiye sharp** (4 komas) and the usual-looking flat is the **küçük mücenneb flat** (5 komas). The program's plain sharp and flat keep their Western value (a semitone); use these two buttons for the Turkish value.
5. With the box off, a file with koma signs is still shown and played correctly; only the editing tools are hidden.
6. Note names show the koma count after the name (for example Mi+4).
7. **Makam key signature:** in the key dialog (with the Turkish tools on) choose Rast under **Makam key signature**: B koma flat and F sharp go into the signature, and note entry and playback use them. Transposing parts ignore it. A quarter-tone (±0.5) key signature in a MusicXML file is read as one koma and the import report says so.
8. **Turkish tuning (AEU):** in the Score information dialog (with the Turkish tools on) tick **Turkish music tuning (AEU)** and the plain ♯ sounds as 4 komas and the plain ♭ as 5 komas (a semitone while the box is off). Only the sound changes; the signs and the notes stay as they are. The setting is saved with the score. When you import a file with koma signs the report reminds you; the setting is never switched on by itself.

Playback: both the built-in and the SoundFont sounds play the koma pitches (SoundFont: at most 8 koma notes at once, more at the nearest semitone). In a MIDI file the koma pitches are pitch bends; koma notes of one part that sound together share one bend.
