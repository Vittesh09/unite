package com.unite.astronomy;

import android.content.SharedPreferences;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.unite.astronomy.widget.UniteWidget;

/** Tells the Home Screen widgets which place and events the app shows. It all stays on the phone. */
@CapacitorPlugin(name = "MoonWidget")
public class MoonWidgetPlugin extends Plugin {
    @PluginMethod
    public void refresh(PluginCall call) {
        SharedPreferences.Editor saved = getContext().getSharedPreferences("unite.widgets", 0).edit();
        Double lat = call.getDouble("lat"), lon = call.getDouble("lon");
        if (lat != null && lon != null) saved.putFloat("lat", lat.floatValue()).putFloat("lon", lon.floatValue());
        JSArray events = call.getArray("events");
        if (events != null) saved.putString("events", events.toString());
        saved.commit();
        UniteWidget.refreshAll(getContext());
        call.resolve();
    }
}
