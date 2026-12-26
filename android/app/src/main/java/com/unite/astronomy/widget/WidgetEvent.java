package com.unite.astronomy.widget;

import android.content.Context;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Shader;

import com.unite.astronomy.widget.Heavens.Body;
import com.unite.astronomy.widget.Heavens.Horizon;
import com.unite.astronomy.widget.Painter.Stars;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;

/** A coming sky event. The app hands over the coming months, and the Moon and meteors are worked out here if they run out. */
final class WidgetEvent {
    final String title, where, art;
    final long at;
    WidgetEvent(String title, String where, String art, long at) { this.title = title; this.where = where; this.art = art; this.at = at; }

    static WidgetEvent next(Context context, WidgetPlace place, long now) {
        // An event stays for an hour after its best moment.
        long from = now - Heavens.HOUR;
        try {
            JSONArray list = new JSONArray(WidgetPlace.saved(context).getString("events", "[]"));
            for (int i = 0; i < list.length(); i++) {
                JSONObject e = list.getJSONObject(i);
                if (e.getLong("at") > from) return new WidgetEvent(e.getString("title"), e.optString("where"), e.optString("art"), e.getLong("at"));
            }
        } catch (JSONException ignored) { /* As if there were none. */ }
        return own(place, from);
    }

    /** Peak dates and radiants of the strongest showers, as in src/astro/sky-events.ts: month, day, declination. */
    private static final int[][] SHOWERS = {{1, 3, 49}, {5, 6, -1}, {8, 12, 58}, {12, 14, 33}};
    private static final String[] SHOWER_NAMES = {"Quadrantid", "Eta Aquariid", "Perseid", "Geminid"};

    private static WidgetEvent own(WidgetPlace place, long from) {
        WidgetEvent first = null;
        for (int year = 0; year < 2; year++) for (int i = 0; i < SHOWERS.length; i++) {
            Calendar c = Calendar.getInstance();
            c.setTimeInMillis(from);
            c.set(c.get(Calendar.YEAR) + year, SHOWERS[i][0] - 1, SHOWERS[i][1], 23, 0, 0);
            long at = c.getTimeInMillis();
            if (at > from && 90 - Math.abs(place.lat - SHOWERS[i][2]) > 20 && (first == null || at < first.at)) first = new WidgetEvent(SHOWER_NAMES[i] + " meteors", "", "meteors", at);
        }
        for (long t = from; t < from + 31 * Heavens.DAY; t += Heavens.HOUR) {
            if (Heavens.moonAngle(t) < 180 && Heavens.moonAngle(t + Heavens.HOUR) >= 180) {
                if (first == null || t < first.at) first = new WidgetEvent("Full Moon", "", "Moon", t + Heavens.HOUR / 2);
                break;
            }
        }
        return first;
    }

    void draw(Look look, WidgetPlace place, boolean beside, float words) {
        Horizon h = new Horizon(at, place.lat, place.lon);
        float x = beside ? look.w - look.h * 0.56f : look.w / 2, y = beside ? look.h / 2 : words / 2 + 2, room = beside ? look.h * 0.7f : Math.min(words - 16, look.w * 0.6f);
        if (art.startsWith("Moon+")) { meeting(look, h, body(art.substring(5)), beside, words); return; }
        switch (art) {
            case "meteors": meteors(look, beside, words); return;
            case "solar":
                look.glow(x, y, room * 0.75f, 0xFFC860, 0x70);
                look.dot(x, y, room / 2, 0xFFFFE2A0);
                // How much is covered differs from place to place, so this is only a sign for it.
                look.dot(x + room * 0.27f, y - room * 0.2f, room / 2, Color.BLACK);
                return;
            case "lunar":
                look.moon(x, y, room, 180, Stars.moonTurn(h));
                look.dot(x, y, room / 2, 0x66A02C10);
                return;
            case "Moon": look.moon(x, y, room, Heavens.moonAngle(at), Stars.moonTurn(h)); return;
            default: Painter.planet(look, body(art), x, y, room);
        }
    }

    private static Body body(String name) {
        for (Body b : Body.values()) if (b.name().equalsIgnoreCase(name)) return b;
        return Body.SATURN;
    }

    /** The Moon and a planet as far apart, and on the same sides of each other, as they will be. */
    private void meeting(Look look, Horizon h, Body planet, boolean beside, float words) {
        double[] moon = h.direction(Body.MOON), other = h.direction(planet);
        Stars.Map map = Stars.facing(h, h.spot(Body.MOON).az, 1, 0, 0);
        float[] a = map.put(moon), b = map.put(other);
        float dx = b[0] - a[0], dy = b[1] - a[1];
        // True to scale, in moon widths, for as long as both fit.
        float apart = (float) (Heavens.apart(moon, other) / 0.53), far = Math.max(0.0001f, (float) Math.hypot(dx, dy));
        dx = dx / far * apart;
        dy = dy / far * apart;
        float left = beside ? look.w * 0.56f : 14, right = look.w - 20, top = 18, bottom = beside ? look.h - 20 : words - 6;
        float size = Math.min(beside ? 44 : 34, Math.min((right - left) / (Math.abs(dx) + 1), (bottom - top) / (Math.abs(dy) + 1)));
        size = Math.max(size, 14);
        float cx = (left + right) / 2, cy = (top + bottom) / 2, mx = cx - dx * size / 2, my = cy - dy * size / 2, px = cx + dx * size / 2, py = cy + dy * size / 2;
        look.glow(mx, my, size * 1.15f, 0xFFEECB, 0x50);
        look.glow(px, py, Math.max(12, size * 0.6f), 0xFFE2B0, 0x60);
        look.moon(mx, my, size, Heavens.moonAngle(at), Stars.moonTurn(h));
        look.dot(px, py, 2.8f, planet == Body.MARS ? 0xFFFFA070 : 0xFFFFF3D8);
    }

    private static void meteors(Look look, boolean beside, float words) {
        // Start and length of each streak, as parts of the space it has.
        float[][] streaks = {{0.92f, 0.1f, 0.5f}, {0.55f, 0.16f, 0.3f}, {0.98f, 0.5f, 0.34f}, {0.7f, 0.55f, 0.18f}};
        float left = beside ? look.w * 0.5f : 12, right = look.w - 14, bottom = beside ? look.h - 16 : words;
        for (float[] s : streaks) {
            float x = left + (right - left) * s[0], y = 12 + (bottom - 12) * s[1], n = Math.min(right - left, bottom) * s[2];
            android.graphics.Paint p = Painter.stroke(Color.WHITE, 1.8f);
            p.setShader(new LinearGradient(x, y, x - n * 1.2f, y + n, 0x00ECE6D8, 0xFFFFF8E8, Shader.TileMode.CLAMP));
            look.canvas.drawLine(x, y, x - n * 1.2f, y + n, p);
            look.glow(x - n * 1.2f, y + n, 7, 0xFFF8E8, 0x70);
        }
    }
}
