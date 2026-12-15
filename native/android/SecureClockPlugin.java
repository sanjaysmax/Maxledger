package com.sanjays.maxledger.full;

import android.os.SystemClock;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Returns the time since the phone started (SystemClock.elapsedRealtime). It
 * keeps counting while the phone sleeps and does not change when the user sets
 * the phone date or time. The app lock uses it so a wrong-PIN wait cannot be
 * skipped by moving the date forward. It starts again from zero after a restart.
 */
@CapacitorPlugin(name = "SecureClock")
public class SecureClockPlugin extends Plugin {

    @PluginMethod
    public void elapsed(PluginCall call) {
        JSObject result = new JSObject();
        result.put("ms", SystemClock.elapsedRealtime());
        call.resolve(result);
    }
}
