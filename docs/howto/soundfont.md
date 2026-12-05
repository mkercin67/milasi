# Çalma Sesi ve SoundFont Rehberi / Playback Sound and SoundFont Guide

---

## Türkçe

### Standart ses
MiLaSi notaları **MuseScore General** SoundFont'u ile çalar (MIT lisanslı, projeyle birlikte gelir). İlk çalışta dosya yüklenir ve çözülür; bu birkaç saniye sürebilir. Tarayıcı sonra hatırlar.

### Araç çubuğundaki "Ses" ayarı
- **MuseScore General (standart)**: gerçekçi çalgı sesleri.
- **Yerleşik sentezleyici**: basit, hafif sesler. SoundFont yüklenemezse program otomatik olarak buna döner ve bir ileti gösterir.
- **Kendi SoundFont'um**: `SoundFont yükle...` ile kendi `.sf2`, `.sf3` veya `.dls` dosyanı seç. Dosya yalnızca senin tarayıcında saklanır (hiçbir yere gönderilmez). `Kendi SoundFont'umu kaldır` ile silinir. Çok büyük dosyalar için program önce sorar.

### Her partinin sesi
- Ses, partinin adından **otomatik** seçilir (örneğin "Flüt" → flüt, "Bağlama" → sitar benzeri tel çalgı, "Vokal" → koro sesi).
- Değiştirmek için **Mikser** açılır, partinin satırındaki ses listesinden bir çalgı seç. "Otomatik (...)" seçeneği ilk haline döndürür.
- Seçim nota dosyasına ve MusicXML'e (`<midi-program>`) kaydedilir. **ABC bunu saklamaz.**
- Çalarken **M** (sustur) ve **S** (solo) hemen duyulur.
- Mikser altta açılan bir panel: her parti için bir şerit (ad, ses listesi, **pan**, seviye göstergesi ve ses ayarı, M, S), sağda **metronom** ve **ana ses** şeritleri. Pan çubuğu bırakılınca uygulanır (çift tık: orta); pan nota dosyasına ve MusicXML'e kaydedilir, ABC'ye değil. Seviye göstergeleri notaları izler (sesi ölçmez).

### WAV dışa aktarma
`Dışa aktar` → ses dosyası (WAV). Dosya, seçili ses kaynağıyla yapılır; mikserdeki sustur/solo/ses ayarları ve seçili aralık dosyaya yansır. SoundFont yüklenemezse yerleşik seslerle yapılır ve bunu bildirir.

### Bilinen sınırlar
`docs/KNOWN_ISSUES.md` bölüm 2: koma/mikrotonal sesler çalınır (en çok 8 koma notası aynı anda; fazlası en yakın yarım sesle), vurmalı çalgı yok, gizli sekmede zamanlama bozulabilir.

### Lisans
MuseScore General: © Frank Wen, Michael Cowgill, S. Christian Collins ve diğerleri, MIT lisansı. Ayrıntı: `docs/THIRD_PARTY.md`.

---

## English

### Standard sound
MiLaSi plays with the **MuseScore General** SoundFont (MIT licence, shipped with the program). The first play loads and decodes the file, which can take a few seconds; the browser remembers it afterwards.

### The "Sound" setting in the toolbar
- **MuseScore General (standard)**: realistic instrument sounds.
- **Built-in synth**: simple, light sounds. If the SoundFont cannot be loaded, the program falls back to it and shows a message.
- **My SoundFont**: choose your own `.sf2`, `.sf3` or `.dls` file with `Load SoundFont...`. It is kept in your browser only (never uploaded). `Remove my SoundFont` deletes it. For a very large file the program asks first.

### The sound of each part
- The sound is chosen **automatically** from the part name (for example "Flute" gives a flute; "Baglama" a sitar-like plucked string; "Vocal" a choir).
- To change it, open the **Mixer** and pick an instrument from the list in the part's row; "Automatic (...)" returns to the default.
- The choice is saved in the score file and in MusicXML (`<midi-program>`). **ABC does not keep it.**
- While playing, **M** (mute) and **S** (solo) are heard at once.
- The mixer is a panel that opens at the bottom: one strip per part (name, sound list, **pan**, level meter and volume, M, S), and a **metronome** and a **master** strip on the right. The pan slider applies when it is let go (double click: centre); pan is saved in the score and in MusicXML, not in ABC. The level meters follow the notes (they do not measure the audio).

### WAV export
`Export` → audio file (WAV). It uses the chosen sound source; the mixer's mute/solo/volume and a selected range apply. If the SoundFont cannot be loaded, the built-in sounds are used and a message says so.

### Known limits
`docs/KNOWN_ISSUES.md` section 2: koma/microtonal pitches are played (at most 8 koma notes at once, more at the nearest semitone), no percussion, timing can drift in a hidden tab.

### Licence
MuseScore General: (c) Frank Wen, Michael Cowgill, S. Christian Collins and others, MIT licence. Details: `docs/THIRD_PARTY.md`.
