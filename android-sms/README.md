# Vector SMS — Android yordamchi ilova

Admin telefonida ishlaydi: har 30 soniyada serverdagi SMS navbatini oladi va SIM kartadan yuboradi.

- Kotlin, minSdk 21, AndroidX'siz. Paket: `uz.vectortalim.sms`.
- Ruxsatlar: SEND_SMS, READ_PHONE_STATE (faqat 2 SIM'dan tanlash), FOREGROUND_SERVICE (+SPECIAL_USE), POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, INTERNET, WAKE_LOCK. SMS o'qish, qo'ng'iroq, kontakt va fayl ruxsatlari yo'q.
- Yig'ish: GitHub Actions (`.github/workflows/vector-sms.yml`). Imzo kaliti GitHub Secrets'da (`SMS_KEYSTORE_B64`, `SMS_KEYSTORE_PASS`), repoga qo'yilmaydi.
- Yangi versiya chiqarish: `app/build.gradle.kts` (versionCode/versionName), `Upd.kt` (CODE/NAME) va repo ildizidagi `sms-version.json` ni bir xil qilib oshiring.
