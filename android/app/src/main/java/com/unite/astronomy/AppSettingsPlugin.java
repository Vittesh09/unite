package com.unite.astronomy;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Opens Unite's page in the phone's settings, where permissions can be turned back on. */
@CapacitorPlugin(name = "AppSettings")
public class AppSettingsPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
        show(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app), call);
    }

    /** The switch for location on the whole phone. */
    @PluginMethod
    public void location(PluginCall call) {
        show(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS), call);
    }

    /** A few phones have no such page, which must not close the app. */
    private void show(Intent page, PluginCall call) {
        try {
            getActivity().startActivity(page);
            call.resolve();
        } catch (ActivityNotFoundException missing) {
            call.reject("No settings page");
        }
    }

    /** Keeps the screen from switching itself off while a page asks for it. */
    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** Whether to stay silent: the phone is on silent or vibrate, or the person is already listening to something. */
    @PluginMethod
    public void quiet(PluginCall call) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        JSObject result = new JSObject();
        result.put("quiet", audio == null || audio.getRingerMode() != AudioManager.RINGER_MODE_NORMAL || audio.isMusicActive());
        call.resolve(result);
    }

    /** The 12 or 24-hour clock chosen in the phone's settings, which a web page can't see. */
    @PluginMethod
    public void clock(PluginCall call) {
        JSObject result = new JSObject();
        result.put("hours", DateFormat.is24HourFormat(getContext()) ? 24 : 12);
        call.resolve(result);
    }
}
