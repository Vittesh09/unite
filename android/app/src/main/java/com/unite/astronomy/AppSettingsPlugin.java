package com.unite.astronomy;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.text.format.DateFormat;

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

    /** The 12 or 24-hour clock chosen in the phone's settings, which a web page can't see. */
    @PluginMethod
    public void clock(PluginCall call) {
        JSObject result = new JSObject();
        result.put("hours", DateFormat.is24HourFormat(getContext()) ? 24 : 12);
        call.resolve(result);
    }
}
