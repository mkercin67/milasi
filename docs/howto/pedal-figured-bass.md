# Piyano Pedalı ve Figürlü Bas Rehberi / Piano Pedal and Figured Bass Guide

---

## Türkçe

### Pedal
1. Pedalın kapsayacağı notaları seç (bir aralık ya da tek nota).
2. Araç çubuğunda **Pedal** düğmesine bas. Pedal, partinin en alttaki porte çizgisinin altına "Ped." ve bırakma işaretiyle yazılır.
3. Aynı aralığı seçip **Pedal**'e yeniden basmak pedalı kaldırır.
4. **Pedal görünümü** listesinden "Ped. ✱" (yazı) ya da "Çizgi" seçilir.
5. Bir pedalın son notasında başka bir pedal başlarsa bu bir **pedal değişimi**dir: ilki o notanın başında kalkar, ikincisi hemen iner.

Çalarken pedal altındaki notalar pedal kalkana kadar ses vermeyi sürdürür (parti içindeki bütün porteler için). WAV dosyasına da aynı şekilde yansır; MIDI dosyasında pedal "sustain" denetleyicisi (CC 64) olarak yazılır.

### Figürlü bas (Rakam)
1. Bas notasını (ya da susu) seç, **Rakam** düğmesine bas.
2. Rakamları yukarıdan aşağıya boşlukla yaz: `6`, `6 4`, `7`, `♯6`, `4 3`. Önüne `#` `b` `n` (diyez, bemol, naturel; çift için `##` `bb`) yazılabilir; arkasına `+` (artı) ya da `\` (çizgili rakam, örn. `6\`).
3. En çok dört rakam, her biri 1–15 arasında olabilir. Tanınmayan parçalar alınmaz ve pencere bunu söyler.
4. Hazır düğmeler: 6, 6 4, 7, ♯, ♭, 4 3, 6 5. **Kaldır** rakamları siler.

Rakamlar notanın altında, söz satırlarının altında ve pedalın üstünde yer alır; kopyala-yapıştır notayla birlikte taşır. Rakamlar henüz çalınmaz.

### MusicXML
Pedal (`<pedal>`: başla, bırak, değiştir) ve figürlü bas (`<figured-bass>`) MusicXML'e yazılır ve okunur. Başka programların dosyalarında pedal partinin son porte'sine konur. Okunamayan kısımlar (ikisi de başlamamış pedal, beşinci rakam, 15'ten büyük sayı) içe aktarma raporunda sayılır. **ABC bunları saklamaz.**

---

## English

### Pedal
1. Select the notes the pedal covers (a range or one note).
2. Press **Pedal** in the toolbar. "Ped." and the release sign are drawn under the bottom staff of the part.
3. Selecting the same range and pressing **Pedal** again removes it.
4. The **Pedal görünümü** list switches between "Ped. ✱" (text) and "Line".
5. When a pedal ends on the note where another starts, it is a **pedal change**: the first comes up at the start of that note and the second goes down at once.

In playback, notes under the pedal ring on until it comes up (on every staff of the part). The WAV export does the same; the MIDI file gets the pedal as the sustain controller (CC 64).

### Figured bass ("Rakam")
1. Select the bass note (or rest) and press **Rakam**.
2. Type the figures from top to bottom, separated by spaces: `6`, `6 4`, `7`, `♯6`, `4 3`. An accidental may stand in front (`#`, `b`, `n`; `##`, `bb` for doubles) and `+` (plus) or `\` (slashed figure, e.g. `6\`) after.
3. Up to four figures, each 1–15. What is not understood is not kept, and the dialog says so.
4. Quick buttons: 6, 6 4, 7, ♯, ♭, 4 3, 6 5. **Kaldır** removes the figures.

Figures sit under the note, below the lyrics and above the pedal; copy and paste carry them with the note. They are not played back.

### MusicXML
Pedal (`<pedal>`: start, stop, change) and figured bass (`<figured-bass>`) are written to and read from MusicXML. In files from other programs the pedal goes on the last staff of the part. What cannot be kept (a pedal never started or released, a fifth figure, a number past 15) is counted in the import report. **ABC does not keep them.**
