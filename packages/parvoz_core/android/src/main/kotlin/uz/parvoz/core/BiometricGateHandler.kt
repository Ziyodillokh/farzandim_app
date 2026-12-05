package uz.parvoz.core

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.security.KeyStore
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/**
 * `uz.parvoz.core/biometric` kanali (TZ U04): faqat kuchli biometriya (`BIOMETRIC_STRONG`). Keystore AES kaliti
 * biometriyasiz ishlamaydi va yangi barmoq izi qo'shilsa bekor bo'ladi; `success` — kalit bilan shifrlash
 * (`CryptoObject`) bajarilgandan keyingina, ya'ni chip tasdiqlagan.
 *
 * Android 9 dan eskisida biometriya taklif qilinmaydi (eski barmoq izi oynasi AppCompat mavzusini talab qiladi) — PIN.
 * Chaqiruvlar asosiy oqimda keladi; kalit amallari — alohida oqimda; bir vaqtda bitta oyna.
 */
internal class BiometricGateHandler(
    private val context: Context,
    private val activity: () -> Activity?,
) {
    /** Keystore amallari (kalit yaratish TEE'da sekin bo'lishi mumkin) — asosiy oqimdan tashqarida, ketma-ket. */
    private val worker: ExecutorService = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var pending: MethodChannel.Result? = null
    private var pendingCreate = false
    private var shown: BiometricPrompt? = null

    fun handle(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "availability" -> result.success(availability())
            "enable" -> prompt(call, result, create = true)
            "authenticate" -> prompt(call, result, create = false)
            "disable" -> worker.execute {
                deleteKey()
                main.post { result.success(null) }
            }
            else -> result.notImplemented()
        }
    }

    /** Activity yoki engine ajraldi — ochiq oyna yopiladi, Dart tomoni javobsiz (abadiy kutib) qolmaydi. */
    fun cancelPending() {
        shown?.cancelAuthentication()
        finish(CANCELLED)
    }

    fun dispose() {
        cancelPending()
        worker.shutdown()
    }

    private fun availability(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return UNSUPPORTED
        return when (BiometricManager.from(context).canAuthenticate(BIOMETRIC_STRONG)) {
            BiometricManager.BIOMETRIC_SUCCESS -> AVAILABLE
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> NOT_ENROLLED
            else -> UNSUPPORTED
        }
    }

    private fun prompt(call: MethodCall, result: MethodChannel.Result, create: Boolean) {
        val host = activity() as? FragmentActivity
        if (host == null || pending != null) return result.success(UNAVAILABLE)
        when (availability()) {
            AVAILABLE -> Unit
            // Barmoq izlari o'chirilgan — kalit ham bekor.
            NOT_ENROLLED -> {
                if (!create) worker.execute { deleteKey() }
                return result.success(if (create) UNAVAILABLE else INVALIDATED)
            }
            else -> return result.success(UNAVAILABLE)
        }
        // Oldindan band qilinadi: kalit tayyorlanayotganda kelgan ikkinchi chaqiruv — UNAVAILABLE.
        pending = result
        pendingCreate = create
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(call.argument<String>("title").orEmpty())
            .setSubtitle(call.argument<String>("subtitle"))
            .setNegativeButtonText(call.argument<String>("cancel") ?: "Cancel")
            .setAllowedAuthenticators(BIOMETRIC_STRONG)
            // iOS Face ID kabi: tanilgach qo'shimcha tasdiq so'ralmaydi (TZ: kuchli biometriya PIN bilan teng).
            .setConfirmationRequired(false)
            .build()
        worker.execute {
            val prepared = prepareCipher(create)
            main.post {
                when (prepared) {
                    is Cipher -> show(host, info, prepared)
                    else -> finish(prepared as String)
                }
            }
        }
    }

    /** Kalit (yoqishda — yangisi) bilan shifrlashga tayyor `Cipher` yoki natija satri. */
    private fun prepareCipher(create: Boolean): Any = try {
        if (create) {
            deleteKey()
            createKey()
        }
        val key = loadKey()
        if (key == null) INVALIDATED else Cipher.getInstance(TRANSFORMATION).apply { init(Cipher.ENCRYPT_MODE, key) }
    } catch (error: KeyPermanentlyInvalidatedException) {
        INVALIDATED
    } catch (error: Exception) {
        UNAVAILABLE
    }

    private fun show(host: FragmentActivity, info: BiometricPrompt.PromptInfo, cipher: Cipher) {
        if (pending == null) return
        if (host.isFinishing || host.isDestroyed) return finish(CANCELLED)
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(authResult: BiometricPrompt.AuthenticationResult) {
                // Chip ruxsat bergan kalit bilan shifrlash — callback'ni soxtalashtirish yetarli emas.
                val proven = runCatching { authResult.cryptoObject?.cipher?.doFinal(PROOF) != null }.getOrDefault(false)
                finish(if (proven) SUCCESS else UNAVAILABLE)
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                finish(
                    when (errorCode) {
                        BiometricPrompt.ERROR_USER_CANCELED,
                        BiometricPrompt.ERROR_NEGATIVE_BUTTON,
                        BiometricPrompt.ERROR_CANCELED -> CANCELLED
                        BiometricPrompt.ERROR_LOCKOUT,
                        BiometricPrompt.ERROR_LOCKOUT_PERMANENT -> LOCKOUT
                        BiometricPrompt.ERROR_NO_BIOMETRICS -> INVALIDATED
                        else -> UNAVAILABLE
                    },
                )
            }
            // onAuthenticationFailed — bitta urinish mos kelmadi, oyna ochiq qoladi.
        }
        try {
            shown = BiometricPrompt(host, ContextCompat.getMainExecutor(host), callback).also {
                it.authenticate(info, BiometricPrompt.CryptoObject(cipher))
            }
        } catch (error: Exception) {
            finish(UNAVAILABLE)
        }
    }

    /** Bitta javob: `pending` olinib, darhol tozalanadi (ikkinchi javob yo'q). */
    private fun finish(outcome: String) {
        val result = pending ?: return
        val created = pendingCreate
        pending = null
        shown = null
        if ((created && outcome != SUCCESS) || outcome == INVALIDATED) worker.execute { deleteKey() }
        result.success(outcome)
    }

    private fun createKey() {
        val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
            .apply {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
                } else {
                    @Suppress("DEPRECATION")
                    setUserAuthenticationValidityDurationSeconds(-1)
                }
            }
            .build()
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE).run {
            init(spec)
            generateKey()
        }
    }

    private fun keyStore(): KeyStore = KeyStore.getInstance(KEYSTORE).apply { load(null) }

    private fun loadKey(): SecretKey? = keyStore().getKey(ALIAS, null) as? SecretKey

    private fun deleteKey() {
        runCatching { keyStore().deleteEntry(ALIAS) }
    }

    private companion object {
        const val KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "uz.parvoz.core.biometric.v1"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        val PROOF = ByteArray(16)

        const val AVAILABLE = "available"
        const val NOT_ENROLLED = "notEnrolled"
        const val UNSUPPORTED = "unsupported"
        const val SUCCESS = "success"
        const val CANCELLED = "cancelled"
        const val LOCKOUT = "lockout"
        const val INVALIDATED = "invalidated"
        const val UNAVAILABLE = "unavailable"
    }
}
