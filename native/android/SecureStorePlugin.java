package com.sanjays.maxledger.full;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Keeps small secrets (the sign-in session) encrypted with a key that lives in
 * the Android Keystore. The key cannot be read out of the phone, so a copy of
 * the app's storage files alone does not reveal the session. Each value is
 * AES-256-GCM encrypted, and its name is bound to it so entries cannot be
 * swapped. Values are only ever stored as encrypted text.
 */
@CapacitorPlugin(name = "SecureStore")
public class SecureStorePlugin extends Plugin {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String KEY_ALIAS = "maxledger_secure_store_v1";
    private static final String FILE = "maxledger_secure_store";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    private static synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance(KEYSTORE);
        store.load(null);

        if (store.containsAlias(KEY_ALIAS)) {
            return (SecretKey) store.getKey(KEY_ALIAS, null);
        }

        KeyGenerator generator =
            KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);

        generator.init(
            new KeyGenParameterSpec.Builder(
                    KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());

        return generator.generateKey();
    }

    private static String encrypt(String name, String value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));

        byte[] iv = cipher.getIV();
        byte[] sealed = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] out = new byte[iv.length + sealed.length];

        System.arraycopy(iv, 0, out, 0, iv.length);
        System.arraycopy(sealed, 0, out, iv.length, sealed.length);

        return Base64.encodeToString(out, Base64.NO_WRAP);
    }

    private static String decrypt(String name, String stored) throws Exception {
        byte[] in = Base64.decode(stored, Base64.NO_WRAP);

        if (in.length <= IV_BYTES) throw new IllegalArgumentException("short value");

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(
            Cipher.DECRYPT_MODE,
            key(),
            new GCMParameterSpec(TAG_BITS, in, 0, IV_BYTES));
        cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));

        byte[] plain = cipher.doFinal(in, IV_BYTES, in.length - IV_BYTES);

        return new String(plain, StandardCharsets.UTF_8);
    }

    @PluginMethod
    public void get(PluginCall call) {
        String name = call.getString("key");

        if (name == null) {
            call.reject("key is required");
            return;
        }

        JSObject result = new JSObject();
        String stored = prefs().getString(name, null);

        if (stored != null) {
            try {
                result.put("value", decrypt(name, stored));
            } catch (AEADBadTagException
                    | KeyPermanentlyInvalidatedException
                    | IllegalArgumentException e) {
                // The key was lost or the entry is damaged. Drop the entry so
                // the person simply signs in again.
                prefs().edit().remove(name).apply();
            } catch (Exception e) {
                // The Keystore may only be failing for now. Keep the entry so a
                // later read can succeed, and tell the app this one failed.
                call.reject("could not read");
                return;
            }
        }

        call.resolve(result);
    }

    @PluginMethod
    public void set(PluginCall call) {
        String name = call.getString("key");
        String value = call.getString("value");

        if (name == null || value == null) {
            call.reject("key and value are required");
            return;
        }

        try {
            // commit(), not apply(): the caller must know the value is saved.
            if (!prefs().edit().putString(name, encrypt(name, value)).commit()) {
                call.reject("could not save");
                return;
            }

            call.resolve();
        } catch (Exception e) {
            call.reject("could not save");
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String name = call.getString("key");

        if (name == null) {
            call.reject("key is required");
            return;
        }

        prefs().edit().remove(name).commit();
        call.resolve();
    }
}
