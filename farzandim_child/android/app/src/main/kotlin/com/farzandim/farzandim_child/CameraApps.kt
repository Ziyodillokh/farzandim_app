package com.farzandim.farzandim_child

import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.provider.MediaStore
import android.util.Log

/**
 * Kamera ilovalari — suratga olish / video intent'larini ochadigan paketlar
 * (tizim kamerasi ham, uchinchi tomon kamera ilovalari ham). Maktab «kamera
 * yopiq» bo'lganda [EnforcementRules] ularni foreground'da bloklaydi.
 *
 * Faqat poll oqimidan; PackageManager so'rovi 5 daqiqa keshlanadi
 * ([BlockPolicy.alwaysAllow] bilan bir xil). Intent'lar manifest `<queries>`
 * da ham e'lon qilingan (QUERY_ALL_PACKAGES'siz qurilmalar uchun ham).
 *
 * Eslatma: `DevicePolicyManager.setCameraDisabled` ishlatilmaydi — oddiy
 * Device Admin uchun u Android 10 (targetSdk 29+) dan SecurityException beradi.
 */
internal class CameraApps(private val ctx: Context) {

    companion object {
        private const val TAG = "CameraApps"
        private const val TTL_MS = 5 * 60 * 1000L

        val CAMERA_ACTIONS: List<String> = listOf(
            MediaStore.ACTION_IMAGE_CAPTURE,
            MediaStore.ACTION_IMAGE_CAPTURE_SECURE,
            MediaStore.ACTION_VIDEO_CAPTURE,
            MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA,
            MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE,
            MediaStore.INTENT_ACTION_VIDEO_CAMERA,
        )
    }

    private var cache: Set<String>? = null
    private var cachedAt = 0L

    fun contains(pkg: String): Boolean = pkg in packages()

    private fun packages(): Set<String> {
        val now = SystemClock.elapsedRealtime()
        cache?.let { if (now - cachedAt in 0 until TTL_MS) return it }
        val pm = ctx.packageManager
        val out = HashSet<String>()
        var failed = false
        for (action in CAMERA_ACTIONS) {
            try {
                pm.queryIntentActivities(Intent(action), 0).forEach { ri ->
                    ri.activityInfo?.packageName?.let { out += it }
                }
            } catch (e: Exception) {
                failed = true
                Log.w(TAG, "kamera ilovalari aniqlanmadi ($action): ${e.message}")
            }
        }
        // Xato bo'lsa va hech narsa topilmasa — keshlanmaydi, keyingi tick qayta so'raydi.
        if (!failed || out.isNotEmpty()) {
            cache = out
            cachedAt = now
        }
        return out
    }
}
