package com.farzandim.teacher

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** FragmentActivity — kuchli biometriya oynasi (`BiometricPrompt`, parvoz_core) uchun. */
class MainActivity : FlutterFragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Ilovalar ro'yxatidagi (recents) rasmda o'quvchi ma'lumoti ko'rinmasin — qulf faqat 5 daqiqadan keyin chiqadi
        // (TZ U04). Skrinshot faqat uy ishini tekshirish ekranida taqiqlanadi (pastda, E14). Android 12 va undan
        // eskisida — Flutter'dagi yopqich (LockGate).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false)
        createPushChannels()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // E14: uy ishini tekshirish ekrani ochiq turganda skrinshot va ekran yozuvi taqiqlanadi (`SecureScreen`, Dart).
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, SECURE_CHANNEL).setMethodCallHandler { call, result ->
            val on = call.arguments as? Boolean
            when {
                call.method != "setSecure" -> result.notImplemented()
                on == null -> result.error("bad_args", "setSecure(bool) kutiladi", null)
                else -> {
                    if (on) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
                    }
                    result.success(null)
                }
            }
        }
    }

    private companion object {
        const val SECURE_CHANNEL = "com.farzandim.teacher/secure"
    }

    /**
     * Push toifalari kanallari (TZ U43): server `ustoz_<toifa>` kanaliga yuboradi (`staff-push.i18n.ts`), o'qituvchi
     * telefon sozlamasida toifani alohida o'chira oladi. Kanal yo'q bo'lsa FCM umumiy kanalga tushiradi — shuning uchun
     * yangi toifa qo'shilganda shu ro'yxatga ham qo'shiladi. Qayta yaratish zararsiz (nom yangilanadi, sozlama saqlanadi).
     * Shoshilinch (`NOW`) toifalar — `high` (ekran tepasida chiqadi). Android mavjud kanal muhimligini faqat pasaytiradi:
     * bu yerda oshirilgani faqat yangi o'rnatishda kuchga kiradi.
     */
    private fun createPushChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val high = NotificationManager.IMPORTANCE_HIGH
        val normal = NotificationManager.IMPORTANCE_DEFAULT
        val channels = listOf(
            Triple("ustoz_rollcall", "Yo'qlama", high),
            Triple("ustoz_parent_message", "Ota-onadan xabar", high),
            Triple("ustoz_early_exit", "Erta ketish so'rovi", high),
            Triple("ustoz_absence_notice", "«Sababli» ariza", high),
            Triple("ustoz_stepped_out", "Dars vaqtida maktabdan chiqish", high),
            // «Darsda yo'q» ham shu toifada (NOW): 15 daqiqada hal qilinmasa, ota-onaga xabar ketadi.
            Triple("ustoz_attendance_conflict", "Davomatda nomuvofiqlik", high),
            Triple("ustoz_homework_submitted", "Tekshirish uchun uy ishi", normal),
            Triple("ustoz_announcement", "Maktab e'loni", normal),
            Triple("ustoz_thread_escalated", "Rahbariyatga bildirilgan suhbat", normal),
            Triple("ustoz_digest", "Ertalabki yig'ma", NotificationManager.IMPORTANCE_LOW),
        )
        getSystemService(NotificationManager::class.java)?.createNotificationChannels(
            channels.map { (id, name, importance) -> NotificationChannel(id, name, importance) },
        )
    }
}
