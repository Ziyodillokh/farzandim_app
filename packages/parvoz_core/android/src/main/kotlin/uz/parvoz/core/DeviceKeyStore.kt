package uz.parvoz.core

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyPairGenerator
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.ProviderException
import java.security.Signature
import java.security.spec.ECGenParameterSpec

/** Kalit amalini bajarib bo'lmadi — Dart tomonda `DeviceKeyException(code)`. */
internal class DeviceKeyError(val code: String, message: String) : Exception(message)

/**
 * Qurilma kaliti (TZ U03): P-256, faqat imzo uchun, Android Keystore'da (bor bo'lsa StrongBox chipida). Yopiq kalit
 * ilovadan tashqariga hech qachon chiqmaydi va zaxira nusxaga tushmaydi. Ochiq kalit — SPKI DER, imzo — DER
 * (server ikkalasini kutadi: docs/USTOZ-AUTH-API.md).
 */
internal class DeviceKeyStore {
    private val keyStore: KeyStore by lazy { KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) } }

    // Qulf butun jarayon uchun bitta: fon isolate'ining engine'i ham o'z plagin nusxasini yaratadi — bir vaqtda ikki kalit
    // yaratilmasin.
    fun publicKey(): String = synchronized(LOCK) {
        val entry = entry() ?: generate()
        Base64.encodeToString(entry.certificate.publicKey.encoded, Base64.NO_WRAP)
    }

    fun sign(message: ByteArray): ByteArray = synchronized(LOCK) {
        val entry = entry() ?: throw DeviceKeyError("NO_KEY", "Device key does not exist")
        Signature.getInstance(SIGNATURE_ALGORITHM).run {
            initSign(entry.privateKey)
            update(message)
            sign()
        }
    }

    fun delete(): Unit = synchronized(LOCK) { deleteEntry() }

    private fun deleteEntry() {
        if (keyStore.containsAlias(ALIAS)) keyStore.deleteEntry(ALIAS)
    }

    private fun entry(): KeyStore.PrivateKeyEntry? = keyStore.getEntry(ALIAS, null) as? KeyStore.PrivateKeyEntry

    private fun generate(): KeyStore.PrivateKeyEntry {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                generate(strongBox = true)
                return entry() ?: throw DeviceKeyError("KEY_NOT_CREATED", "StrongBox key was not stored")
            } catch (unavailable: ProviderException) {
                // StrongBox yo'q yoki band (`StrongBoxUnavailableException` — ko'p arzon telefonlar) — oddiy Keystore (TEE).
                // Ota klass ushlanadi: API 28 dan eski qurilmada yangi klass nomi yuklanmaydi.
                deleteEntry()
            } catch (unsupported: GeneralSecurityException) {
                // Ba'zi telefonlar StrongBox so'rovini `InvalidAlgorithmParameterException` / `KeyStoreException` bilan rad etadi.
                deleteEntry()
            }
        }
        generate(strongBox = false)
        return entry() ?: throw DeviceKeyError("KEY_NOT_CREATED", "Keystore key was not stored")
    }

    private fun generate(strongBox: Boolean) {
        val spec = KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
            .setAlgorithmParameterSpec(ECGenParameterSpec(CURVE))
            .setDigests(KeyProperties.DIGEST_SHA256)
            .apply { if (strongBox && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) setIsStrongBoxBacked(true) }
            .build()
        KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, ANDROID_KEYSTORE).run {
            initialize(spec)
            generateKeyPair()
        }
    }

    private companion object {
        val LOCK = Any()
        const val ANDROID_KEYSTORE = "AndroidKeyStore"
        const val ALIAS = "parvoz_ustoz_device_key_v1"
        const val CURVE = "secp256r1"
        const val SIGNATURE_ALGORITHM = "SHA256withECDSA"
    }
}
