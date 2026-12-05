package com.farzandim.teacher

import android.os.Build
import android.os.Bundle
import io.flutter.embedding.android.FlutterFragmentActivity

/** FragmentActivity — kuchli biometriya oynasi (`BiometricPrompt`, parvoz_core) uchun. */
class MainActivity : FlutterFragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Ilovalar ro'yxatidagi (recents) rasmda o'quvchi ma'lumoti ko'rinmasin — qulf faqat 5 daqiqadan keyin chiqadi
        // (TZ U04). Skrinshot taqiqlanmaydi. Android 12 va undan eskisida — Flutter'dagi yopqich (LockGate).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false)
    }
}
