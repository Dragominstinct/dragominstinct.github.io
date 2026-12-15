# مؤثرات صوتية — المصدر والرخصة

كل الملفات هنا **CC0 1.0** (Creative Commons Zero): مفيش حقوق محفوظة، ومفيش إسناد إجباري.
سجلت المصدر والرخصة والتحويل لكل ملف عشان يبقى فيه أثر لو احتاجنا نثبت المصدر.

| الملف | الأصل | المصدر | الرخصة |
|---|---|---|---|
| tap.mp3 | select_002.ogg | Kenney — Interface Sounds 1.0 (kenney.nl/assets/interface-sounds) | CC0 1.0 |
| open.mp3 | maximize_004.ogg | Kenney — Interface Sounds 1.0 | CC0 1.0 |
| close.mp3 | minimize_009.ogg | Kenney — Interface Sounds 1.0 | CC0 1.0 |
| build.mp3 | drop_001.ogg | Kenney — Interface Sounds 1.0 | CC0 1.0 |
| done.mp3 | confirmation_002.ogg | Kenney — Interface Sounds 1.0 | CC0 1.0 |
| error.mp3 | error_006.ogg | Kenney — Interface Sounds 1.0 | CC0 1.0 |

نص رخصة الحزمة الأصلية: "License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/"

## التحويل (موحّد لكل الملفات)

1. فك الترميز إلى mono 44.1kHz WAV.
2. قياس mean_volume و max_volume على الـWAV أحادي القناة (مش على الأصل، عشان الـdownmix بيغيّر المستوى).
3. رفع/خفض بمقدار ثابت للوصول لـ mean = -18 dB.
4. لو القمة بعد الرفع تعدّي -1.5 dBFS: alimiter (limit 0.84، attack 0.1ms، release 20ms).
5. ترميز mp3 mono 44.1kHz **64kbps** — عند 48kbps ملف open كان بيفقد 4 ديسيبل من طاقته، فرفعت الـbitrate للكل عشان القياسات تبقى صادقة.

القياس النهائي على الملفات المنشورة: mean من -18.3 لـ -21.0 (فرق 2.7 ديسيبل)، وأعلى قمة -1.1 dBFS.
