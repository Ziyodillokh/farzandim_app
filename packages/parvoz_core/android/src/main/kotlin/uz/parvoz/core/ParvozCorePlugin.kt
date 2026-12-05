package uz.parvoz.core

import android.app.Activity
import android.os.Handler
import android.os.Looper
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.embedding.engine.plugins.activity.ActivityAware
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * `uz.parvoz.core/device_key` kanali. Keystore amallari (ayniqsa StrongBox) sekin bo'lishi mumkin — asosiy oqimni
 * to'xtatmaslik uchun alohida oqimda bajariladi, natija asosiy oqimga qaytariladi.
 * `uz.parvoz.core/biometric` — alohida kanal (`BiometricGateHandler`): biometriya oynasi kalit amallarini to'smaydi.
 */
class ParvozCorePlugin : FlutterPlugin, MethodChannel.MethodCallHandler, ActivityAware {
    private lateinit var channel: MethodChannel
    private lateinit var biometricChannel: MethodChannel
    private var activity: Activity? = null
    private var biometric: BiometricGateHandler? = null
    private val keys = DeviceKeyStore()
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    override fun onAttachedToEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        channel = MethodChannel(binding.binaryMessenger, CHANNEL)
        channel.setMethodCallHandler(this)
        val gate = BiometricGateHandler(binding.applicationContext) { activity }
        biometric = gate
        biometricChannel = MethodChannel(binding.binaryMessenger, BIOMETRIC_CHANNEL)
        biometricChannel.setMethodCallHandler(gate::handle)
    }

    override fun onDetachedFromEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        channel.setMethodCallHandler(null)
        biometricChannel.setMethodCallHandler(null)
        biometric?.dispose()
        biometric = null
        executor.shutdown()
    }

    override fun onAttachedToActivity(binding: ActivityPluginBinding) {
        activity = binding.activity
    }

    override fun onDetachedFromActivityForConfigChanges() {
        // Ochiq biometriya oynasi eski Activity'ga bog'langan — bekor qilinadi, xodim qayta bosadi.
        biometric?.cancelPending()
        activity = null
    }

    override fun onReattachedToActivityForConfigChanges(binding: ActivityPluginBinding) {
        activity = binding.activity
    }

    override fun onDetachedFromActivity() {
        biometric?.cancelPending()
        activity = null
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "publicKey" -> run(result) { keys.publicKey() }
            "sign" -> {
                val message = call.argument<ByteArray>("message")
                if (message == null) {
                    result.error("BAD_ARGUMENT", "message is required", null)
                } else {
                    run(result) { keys.sign(message) }
                }
            }
            "delete" -> run(result) { keys.delete() }
            else -> result.notImplemented()
        }
    }

    private fun run(result: MethodChannel.Result, work: () -> Any?) {
        executor.execute {
            try {
                val value = work().takeUnless { it is Unit }
                main.post { result.success(value) }
            } catch (error: DeviceKeyError) {
                main.post { result.error(error.code, error.message, null) }
            } catch (error: Throwable) {
                // Har qanday xatoda ham javob qaytadi — Dart tomoni abadiy kutib qolmaydi.
                main.post { result.error("KEYSTORE_ERROR", error.message, null) }
            }
        }
    }

    private companion object {
        const val CHANNEL = "uz.parvoz.core/device_key"
        const val BIOMETRIC_CHANNEL = "uz.parvoz.core/biometric"
    }
}
