package com.unite.astronomy;

import android.graphics.Bitmap;
import android.graphics.Color;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

/** Moon phase and bitmap renderer for the home-screen widget. */
public final class MoonPhase {
    private MoonPhase() {}

    public static final class Info {
        public final double phase;
        public final double illumination;
        public final String name;
        public final int illuminationPercent;

        Info(double phase, double illumination, String name) {
            this.phase = phase;
            this.illumination = illumination;
            this.name = name;
            this.illuminationPercent = (int) Math.round(illumination * 100.0);
        }
    }

    public static Info forNow() {
        return forDate(System.currentTimeMillis());
    }

    /**
     * Phase from the Moon's mean elongation plus its largest periodic terms (Meeus, Astronomical
     * Algorithms, ch. 48). Within 1% of the lit fraction the app shows.
     */
    public static Info forDate(long epochMs) {
        double t = (epochMs / 86400000.0 + 2440587.5 - 2451545.0) / 36525.0;
        double d = 297.8501921 + 445267.1114034 * t;
        double sun = Math.toRadians(357.5291092 + 35999.0502909 * t);
        double moon = Math.toRadians(134.9633964 + 477198.8675055 * t);
        double elong = Math.toRadians(d);
        double angle = d
            + 6.289 * Math.sin(moon)
            - 2.100 * Math.sin(sun)
            + 1.274 * Math.sin(2 * elong - moon)
            + 0.658 * Math.sin(2 * elong)
            + 0.214 * Math.sin(2 * moon)
            + 0.110 * Math.sin(elong);
        angle = ((angle % 360.0) + 360.0) % 360.0;
        double illumination = (1.0 - Math.cos(Math.toRadians(angle))) / 2.0;
        return new Info(angle / 360.0, illumination, nameFor(angle));
    }

    /** Same names and limits as phaseName() in src/astro/ephemeris.ts. */
    static String nameFor(double angle) {
        if (angle < 6.5 || angle > 353.5) return "New Moon";
        if (Math.abs(angle - 90) < 6.5) return "First quarter";
        if (Math.abs(angle - 180) < 6.5) return "Full Moon";
        if (Math.abs(angle - 270) < 6.5) return "Last quarter";
        if (angle < 90) return "Waxing crescent";
        if (angle < 180) return "Waxing gibbous";
        return angle < 270 ? "Waning gibbous" : "Waning crescent";
    }

    public static String todayLabel() {
        Calendar cal = Calendar.getInstance(TimeZone.getDefault());
        return String.format(
            Locale.US,
            "%s %d",
            cal.getDisplayName(Calendar.MONTH, Calendar.SHORT, Locale.getDefault()),
            cal.get(Calendar.DAY_OF_MONTH)
        );
    }

    /**
     * Static disc using the same sun direction as the in-app 3D moon (Lambert sphere).
     * Waxing lights the right limb (northern view). No interaction.
     */
    public static Bitmap renderDisc(int sizePx, double phase) {
        Bitmap bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        int[] pixels = new int[sizePx * sizePx];
        double cx = (sizePx - 1) / 2.0;
        double cy = (sizePx - 1) / 2.0;
        double radius = sizePx * 0.42;
        double angle = phase * 2.0 * Math.PI;
        double lx = Math.sin(angle);
        double ly = 0.12;
        double lz = -Math.cos(angle);
        double len = Math.sqrt(lx * lx + ly * ly + lz * lz);
        if (len == 0) len = 1;
        lx /= len;
        ly /= len;
        lz /= len;
        double[][] craters = {
            {0.22, -0.18, 0.11},
            {-0.28, 0.12, 0.09},
            {0.08, 0.30, 0.14},
            {-0.12, -0.32, 0.07},
            {0.34, 0.16, 0.06},
            {-0.34, -0.08, 0.08},
            {0.02, 0.02, 0.05}
        };
        for (int y = 0; y < sizePx; y++) {
            for (int x = 0; x < sizePx; x++) {
                double dx = (x - cx) / radius;
                double dy = (y - cy) / radius;
                double d2 = dx * dx + dy * dy;
                if (d2 > 1.0) {
                    pixels[y * sizePx + x] = Color.TRANSPARENT;
                    continue;
                }
                double nz = Math.sqrt(Math.max(0.0, 1.0 - d2));
                double nx = dx;
                double ny = -dy;
                double ndotl = Math.max(0.0, nx * lx + ny * ly + nz * lz);
                double shade = Math.pow(ndotl, 0.85);
                double albedo = 0.82 + 0.18 * nz;
                for (double[] crater : craters) {
                    double crx = dx - crater[0];
                    double cry = dy - crater[1];
                    double crr = crater[2];
                    double cd = (crx * crx + cry * cry) / (crr * crr);
                    if (cd < 1.0) albedo *= 0.72 + 0.28 * cd;
                }
                double litR = 255.0 * albedo;
                double litG = 243.0 * albedo;
                double litB = 220.0 * albedo;
                double nightR = 18.0 + 16.0 * nz;
                double nightG = 16.0 + 14.0 * nz;
                double nightB = 14.0 + 12.0 * nz;
                int r = clampByte(nightR + (litR - nightR) * shade);
                int g = clampByte(nightG + (litG - nightG) * shade);
                int b = clampByte(nightB + (litB - nightB) * shade);
                pixels[y * sizePx + x] = Color.argb(255, r, g, b);
            }
        }
        bmp.setPixels(pixels, 0, sizePx, 0, 0, sizePx, sizePx);
        return bmp;
    }

    private static int clampByte(double value) {
        return Math.max(0, Math.min(255, (int) Math.round(value)));
    }
}
