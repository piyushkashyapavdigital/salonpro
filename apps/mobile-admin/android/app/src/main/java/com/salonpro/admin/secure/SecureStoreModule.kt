package com.salonpro.admin.secure

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Keystore-backed storage for the session token.
 *
 * Each value is encrypted with an AES/GCM key held by Android Keystore (the key
 * material never leaves the secure hardware/OS store) and the ciphertext is kept
 * in private SharedPreferences. Exposed to JS as `NativeModules.SalonSecureStore`.
 */
class SecureStoreModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  private val prefs = reactContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  @ReactMethod
  fun getItem(key: String, promise: Promise) {
    try {
      val stored = prefs.getString(key, null)
      if (stored == null) {
        promise.resolve(null)
        return
      }
      val parts = stored.split(":")
      if (parts.size != 2) {
        promise.resolve(null)
        return
      }
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(
        Cipher.DECRYPT_MODE,
        secretKey(),
        GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)),
      )
      val plain = cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP))
      promise.resolve(String(plain, Charsets.UTF_8))
    } catch (error: Exception) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun setItem(key: String, value: String, promise: Promise) {
    try {
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.ENCRYPT_MODE, secretKey())
      val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
      val encoded =
        Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" +
          Base64.encodeToString(encrypted, Base64.NO_WRAP)
      prefs.edit().putString(key, encoded).apply()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("secure_store_failed", error.message, error)
    }
  }

  @ReactMethod
  fun deleteItem(key: String, promise: Promise) {
    try {
      prefs.edit().remove(key).apply()
      promise.resolve(true)
    } catch (error: Exception) {
      promise.reject("secure_store_failed", error.message, error)
    }
  }

  private fun secretKey(): SecretKey {
    val store = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
    val existing = store.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry
    if (existing != null) return existing.secretKey
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
    generator.init(
      KeyGenParameterSpec.Builder(
        KEY_ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build(),
    )
    return generator.generateKey()
  }

  companion object {
    const val NAME = "SalonSecureStore"
    private const val PREFS = "salonpro_secure"
    private const val KEY_ALIAS = "salonpro_session_key"
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
  }
}
