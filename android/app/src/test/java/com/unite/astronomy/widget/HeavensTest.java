package com.unite.astronomy.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import com.unite.astronomy.widget.Heavens.Body;
import com.unite.astronomy.widget.Heavens.Horizon;
import com.unite.astronomy.widget.Heavens.Spot;

import org.junit.Test;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.stream.Collectors;

/** The widget's own sky against the app's: 120 moments over ten years, in five places. */
public class HeavensTest {
    private static final Body[] BODIES = {Body.SUN, Body.MOON, Body.VENUS, Body.MARS, Body.JUPITER, Body.SATURN};

    private static List<String> rows() throws IOException {
        try (BufferedReader in = new BufferedReader(new InputStreamReader(HeavensTest.class.getResourceAsStream("/sky.txt"), StandardCharsets.UTF_8))) {
            return in.lines().filter((l) -> !l.startsWith("#")).collect(Collectors.toList());
        }
    }

    private static double gap(double alt, double az, Spot b) {
        return Math.toDegrees(Math.acos(Math.min(1, Math.sin(Math.toRadians(alt)) * Math.sin(Math.toRadians(b.alt)) + Math.cos(Math.toRadians(alt)) * Math.cos(Math.toRadians(b.alt)) * Math.cos(Math.toRadians(az - b.az)))));
    }

    @Test
    public void everythingIsWhereTheAppPutsIt() throws IOException {
        double[] worst = new double[7];
        for (String row : rows()) {
            String[] f = row.split("\\|");
            Horizon h = new Horizon(Long.parseLong(f[0]), Double.parseDouble(f[1]), Double.parseDouble(f[2]));
            String[] spots = f[3].split(" ");
            for (int i = 0; i < 7; i++) {
                String[] p = spots[i].split(",");
                Spot mine = i < 6 ? h.spot(BODIES[i]) : h.spot(Heavens.fixed(101.287, -16.716));
                // Below the horizon nobody sees it, and the two treat the air's bending differently there.
                if (Double.parseDouble(p[0]) < 1) continue;
                worst[i] = Math.max(worst[i], gap(Double.parseDouble(p[0]), Double.parseDouble(p[1]), mine));
            }
        }
        System.out.println("Largest difference in degrees, Sun Moon Venus Mars Jupiter Saturn Sirius: " + java.util.Arrays.toString(worst));
        for (double w : worst) assertTrue("off by " + w, w < 0.15);
    }

    @Test
    public void moonAndBrightnessAgree() throws IOException {
        int moved = 0;
        for (String row : rows()) {
            String[] f = row.split("\\|");
            long t = Long.parseLong(f[0]);
            String[] mags = f[4].split(" ");
            for (int i = 0; i < 4; i++) assertEquals(BODIES[i + 2] + " " + t, Double.parseDouble(mags[i]), Heavens.magnitude(BODIES[i + 2], t), 0.35);
            assertEquals(0, Math.abs((Double.parseDouble(f[5]) - Heavens.moonAngle(t) + 540) % 360 - 180), 0.05);
            assertEquals(Double.parseDouble(f[6]), Heavens.moonLit(t), 0.005);
            if (Integer.parseInt(f[7]) != Heavens.nakshatra(t)) moved++;
        }
        // Only a moment right on the line between two could differ.
        assertTrue(moved + " nakshatras differ", moved <= 1);
    }

    @Test
    public void saysWhatTheAppSaysOnOneNight() {
        long night = 1798300800000L;
        assertEquals("Waning gibbous", Heavens.phaseName(Heavens.moonAngle(night)));
        assertEquals("Orion", Finder.inTheStars(night, 19.08, 72.88).name());
        assertEquals("High in the southeast", Finder.inTheStars(night, 19.08, 72.88).where());
        assertEquals("Saturn", Finder.best(night, 19.08, 72.88).name());
        // The app says Saturn sets at 12:54:50 am in India.
        assertEquals(1798313090000L, Heavens.sets(Body.SATURN, night, 19.08, 72.88), 2 * Heavens.MINUTE);
    }

    @Test
    public void copesWithSummerNightsThatNeverGetDark() {
        assertEquals(null, Finder.best(1813752000000L, 69.65, 18.96).spot);
        assertTrue(Finder.inTheStars(1798300800000L, -77.85, 166.67).spot == null);
    }
}
