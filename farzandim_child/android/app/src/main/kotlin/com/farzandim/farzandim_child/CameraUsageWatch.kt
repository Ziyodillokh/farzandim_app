package com.farzandim.farzandim_child

import android.app.KeyguardManager
import android.content.Context
import android.hardware.camera2.CameraManager
import android.os.Handler
import android.util.Log

/**
 * Hozir kamerani biror ilova ishlatyaptimi — `CameraManager.AvailabilityCallback`
 * (ruxsat talab qilmaydi). Kamera ilovasi bo'lmagan, lekin kamerani o'zi
 * ochadigan ilovalar (messenjer, skaner) uchun: maktab «kamera yopiq»
 * bo'lsa [EnforcementRules] foreground ilovani bloklaydi (Android 9+ da
 * kamerani faqat foreground ilova ocha oladi).
 *
 * Qulf ekranida (keyguard) band bo'lgan kamera hisobga olinmaydi — yuz bilan
 * ochish kamerani qisqa ochadi va qulf ochilgan ilova noto'g'ri bloklanardi.
 *
 * Callback'lar poll oqimida keladi ([register] handler'i); holat o'zgarsa
 * [onChange] (darhol tekshiruv). Hech qanday xato servisni yiqitmaydi.
 */
internal class CameraUsageWatch(
    ctx: Context,
    private val onChange: () -> Unit,
) {
    companion object {
        private const val TAG = "CameraUsageWatch"
    }

    private val cameraManager = ctx.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
    private val keyguard = ctx.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager

    @Volatile
    private var inUseIds: Set<String> = emptySet()
    private var registered = false
    private var loggedError = false

    private val callback = object : CameraManager.AvailabilityCallback() {
        override fun onCameraUnavailable(cameraId: String) {
            if (isLocked()) return
            if (cameraId in inUseIds) return
            inUseIds = inUseIds + cameraId
            notifyChange()
        }

        override fun onCameraAvailable(cameraId: String) {
            if (cameraId !in inUseIds) return
            inUseIds = inUseIds - cameraId
            notifyChange()
        }
    }

    /** Biror kamera hozir band (qulf ochiq paytda ochilgan). */
    fun inUse(): Boolean = inUseIds.isNotEmpty()

    fun register(handler: Handler) {
        if (registered) return
        val manager = cameraManager ?: return
        try {
            manager.registerAvailabilityCallback(callback, handler)
            registered = true
        } catch (e: Exception) {
            logError("kamera kuzatuvi yoqilmadi", e)
        }
    }

    fun unregister() {
        if (!registered) return
        registered = false
        inUseIds = emptySet()
        try {
            cameraManager?.unregisterAvailabilityCallback(callback)
        } catch (e: Exception) {
            logError("kamera kuzatuvi o'chirilmadi", e)
        }
    }

    private fun isLocked(): Boolean =
        try {
            keyguard?.isKeyguardLocked == true
        } catch (e: Exception) {
            false
        }

    private fun notifyChange() {
        try {
            onChange()
        } catch (e: Exception) {
            logError("kamera holati uzatilmadi", e)
        }
    }

    private fun logError(message: String, e: Exception) {
        if (!loggedError) {
            loggedError = true
            Log.e(TAG, message, e)
        } else {
            Log.w(TAG, "$message: ${e.message}")
        }
    }
}
