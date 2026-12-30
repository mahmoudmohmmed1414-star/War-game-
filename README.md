# رِفْرَاف (Sky Hop)

لعبة أندرويد ثنائية الأبعاد بسيطة وممتعة مبنية باستخدام **HTML5 Canvas** و **JavaScript**، ومهيّأة عبر **Capacitor 8** للتحويل إلى تطبيق أندرويد رسمي مع دمج إعلانات **Google AdMob** وبناء تلقائي عبر **GitHub Actions**.

## المميزات
- تصميم عمودي متجاوب بالكامل مع شاشات الهواتف (`100dvh` + `safe-area-inset`).
- تحكم فوري باللمس أو النقر (أو `Space` / `↑` على الحاسوب) للقفز وتفادي الأعمدة.
- خلفية ديناميكية تتدرج بسلاسة مع ارتفاع النتيجة (صباح → غروب → ليل مرصّع بالنجوم والقمر).
- نجوم ذهبية إضافية داخل المسارات (`+3` نقاط) مع مؤثرات جسيمات واهتزاز خفيف عند الاصطدام.
- شاشة بداية، إيقاف مؤقت تلقائي عند الخلفية، نظام أعلى نتيجة (`High Score`) محفوظ محلياً، ونظام ميداليات (برونزية / فضية / ذهبية / بلاتينية).
- مؤثرات صوتية مدمجة عبر **Web Audio API** (تعمل بدون إنترنت) مع زر لكتم الصوت.
- دمج **Google AdMob** (`@capacitor-community/admob`) باستخدام المعرّفات التجريبية الرسمية:
  - إعلان **بانر تكيّفي (Adaptive Banner)** في أسفل الشاشة مع مساحة محجوزة لا تغطي اللعب.
  - إعلان **بيني (Interstitial)** يظهر عند خسارة اللاعب.
  - إعلان **بمكافأة (Rewarded Ad)** لفتح أشكال الطائر في متجر المظهر.
- **نظام مستويات وأجواء ديناميكية**: تتغير الأجواء والسرعة تلقائياً كل 10 نقاط (`صباح مشرق` ← `وقت الغروب` ← `ليل مقمر مع نجوم متلألئة`).
- **متجر أشكال الطائر (`Skins`)**: الكلاسيكي، الطائر الذهبي، الأزرق السريع، وطائر النينجا — تُفتح بتحقيق أعلى نتيجة جديدة أو عبر إعلان بمكافأة.
- **درع حماية (`Shield`)**: عنصر مساعد يظهر في الطريق ويحمي الطائر من الاصطدام لمرة واحدة مع مؤثرات صوتية وبصرية.
- **سياسة الخصوصية (`Privacy Policy`)**: متوفرة داخل شاشة البداية وكملف مستقل (`www/privacy-policy.html`).
- ملف سير عمل **GitHub Actions** لبناء **APK** (للتجربة على هاتفك) و **AAB** (للرفع على Google Play) تلقائياً عند كل تحديث على فرع `main`.

## هيكلة المشروع
- `www/` — ملفات اللعبة (`index.html`, `styles.css`, `privacy-policy.html`, `js/game.js`, `js/skins.js`, `js/audio.js`, `js/admob.js`, `assets/icon.svg`).
- `android/` — مشروع الأندرويد المولّد والمضبوط عبر Capacitor.
- `capacitor.config.json` — إعدادات التطبيق واسم الحزمة (`com.rifraf.skyhop`).
- `.github/workflows/android-build.yml` — سير عمل بناء APK و AAB تلقائياً.

## الأوامر الأساسية
```bash
# تثبيت الحزم
npm install

# مزامنة التعديلات من www/ إلى مشروع Android
npm run cap:sync

# تجربة اللعبة على المتصفح محلياً
npm run serve

# بناء APK للتجربة
npm run android:apk

# بناء AAB لمتجر Google Play
npm run android:aab
```

## استبدال معرّفات AdMob التجريبية بالمعرّفات الحقيقية
المشروع يستخدم حالياً المعرّفات التجريبية الرسمية من Google:
- **App ID** (في `android/app/src/main/res/values/strings.xml`):
  `ca-app-pub-3940256099942544~3347511713`
- **Banner Unit ID** (في `www/js/admob.js`):
  `ca-app-pub-3940256099942544/6300978111`
- **Interstitial Unit ID** (في `www/js/admob.js`):
  `ca-app-pub-3940256099942544/1033173712`
- **Rewarded Unit ID** (في `www/js/admob.js`):
  `ca-app-pub-3940256099942544/5224354917`

قبل النشر على Google Play، استبدل القيم السابقة بمعرّفاتك الحقيقية من لوحة AdMob، وغيّر `isTesting` إلى `false` في `www/js/admob.js` و `initializeForTesting` إلى `false` في `capacitor.config.json`.

## البناء التلقائي عبر GitHub Actions (APK & AAB)
عند كل `push` إلى فرع `main`، ينتج GitHub Actions ملفيّ Artifacts قابلين للتحميل من تبويب **Actions**:
- `rifraf-debug-apk` — ملف APK جاهز للتثبيت المباشر والتجربة على هاتفك.
- `rifraf-release-aab` — ملف AAB مخصص لـ Google Play.

### توقيع ملف AAB للنشر على Google Play (اختياري الآن)
لتوليد ملف AAB موقّع جاهز للرفع على Google Play، أضف هذه القيم في **Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64`: محتوى ملف `.jks` محوّل إلى Base64.
- `ANDROID_KEYSTORE_PASSWORD`: كلمة مرور Keystore.
- `ANDROID_KEY_ALIAS`: اسم المفتاح (Alias).
- `ANDROID_KEY_PASSWORD`: كلمة مرور المفتاح.

*(في حال عدم إضافتها حالياً، يستمر سير العمل بنجاح وينتج ملف APK للتجربة + ملف AAB غير موقّع للتحقق.)*
