package com.unite.astronomy;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.view.HapticFeedbackConstants;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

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

    /** Only copies of what came from the internet. What people saved in Unite is kept elsewhere. */
    @PluginMethod
    public void clear(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            getBridge().getWebView().clearCache(true);
            call.resolve();
        });
    }

    /** The 12 or 24-hour clock chosen in the phone's settings, which a web page can't see. */
    @PluginMethod
    public void clock(PluginCall call) {
        JSObject result = new JSObject();
        result.put("hours", DateFormat.is24HourFormat(getContext()) ? 24 : 12);
        call.resolve(result);
    }

    /** One of the phone's own touch effects. It stays still when the person has turned those off. */
    @PluginMethod
    public void feel(PluginCall call) {
        boolean recent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R;
        int effect;
        switch (call.getString("kind", "tick")) {
            case "firm": effect = HapticFeedbackConstants.LONG_PRESS; break;
            case "success": effect = recent ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.LONG_PRESS; break;
            case "warning": effect = recent ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS; break;
            default: effect = HapticFeedbackConstants.CLOCK_TICK;
        }
        getActivity().runOnUiThread(() -> {
            getBridge().getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }

    /** Whether Google Play has a newer Unite. A copy from anywhere else is told no. */
    @PluginMethod
    public void newer(PluginCall call) {
        AppUpdateManagerFactory.create(getContext()).getAppUpdateInfo()
            .addOnSuccessListener((info) -> {
                JSObject result = new JSObject();
                result.put("ready", canRenew(info));
                result.put("version", String.valueOf(info.availableVersionCode()));
                call.resolve(result);
            })
            .addOnFailureListener((problem) -> call.reject("No answer from Google Play"));
    }

    private boolean canRenew(AppUpdateInfo info) {
        int found = info.updateAvailability();
        // One that was begun and left half-way can be picked up again.
        return found == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
            || (found == UpdateAvailability.UPDATE_AVAILABLE && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
    }

    /** Google Play covers the screen, installs the new version and opens it. */
    @PluginMethod
    public void renew(PluginCall call) {
        AppUpdateManager play = AppUpdateManagerFactory.create(getContext());
        play.getAppUpdateInfo()
            .addOnSuccessListener((info) -> {
                if (!canRenew(info)) { call.reject("Nothing newer"); return; }
                play.startUpdateFlow(info, getActivity(), AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE));
                call.resolve();
            })
            .addOnFailureListener((problem) -> call.reject("No answer from Google Play"));
    }
}
