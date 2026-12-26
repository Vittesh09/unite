package com.unite.astronomy.widget;

import android.content.Context;
import android.content.SharedPreferences;

import com.unite.astronomy.R;

import java.util.List;
import java.util.TimeZone;

/** The place chosen in Unite, or before that the largest city that keeps the phone's time. It never leaves the phone. */
final class WidgetPlace {
    final double lat, lon;
    WidgetPlace(double lat, double lon) { this.lat = lat; this.lon = lon; }

    static SharedPreferences saved(Context context) { return context.getSharedPreferences("unite.widgets", Context.MODE_PRIVATE); }

    static WidgetPlace of(Context context) {
        SharedPreferences saved = saved(context);
        if (saved.contains("lat")) return new WidgetPlace(saved.getFloat("lat", 0), saved.getFloat("lon", 0));
        String zone = TimeZone.getDefault().getID();
        if (zone.equals("Asia/Calcutta")) zone = "Asia/Kolkata";
        String city = "/" + zone.substring(zone.lastIndexOf('/') + 1);
        WidgetPlace near = null;
        List<String> zones = Look.readLines(context, R.raw.widget_zones);
        for (String line : zones) {
            String[] parts = line.split("\\|");
            WidgetPlace place = new WidgetPlace(Double.parseDouble(parts[1]), Double.parseDouble(parts[2]));
            if (parts[0].equals(zone)) return place;
            if (parts[0].endsWith(city)) near = place;
        }
        // Somewhere on the right side of the world, when the zone is unknown.
        return near != null ? near : new WidgetPlace(20, TimeZone.getDefault().getRawOffset() / 240_000.0);
    }
}
