package com.unite.astronomy.widget;

import com.unite.astronomy.widget.Heavens.Body;
import com.unite.astronomy.widget.Heavens.Horizon;
import com.unite.astronomy.widget.Heavens.Spot;

/** Chooses what is worth looking at, and when. Now if it is dark, otherwise this evening. */
public final class Finder {
    private Finder() {}

    static final class Pattern {
        final String name;
        /** Its name in the list of lines. */
        final String lines;
        final double[] at;
        Pattern(String name, String lines, double ra, double dec) { this.name = name; this.lines = lines; at = Heavens.fixed(ra, dec); }
    }

    /** Patterns most people can pick out. The same list as src/astro/tonight-line.ts. */
    static final Pattern[] PATTERNS = {
        new Pattern("Orion", "Orion", 84.05, -1.2), new Pattern("Scorpius", "Scorpius", 252, -32), new Pattern("The Great Bear", "Ursa Major", 186, 56), new Pattern("Leo", "Leo", 160, 16),
        new Pattern("Cygnus", "Cygnus", 305, 41), new Pattern("Cassiopeia", "Cassiopeia", 14, 60), new Pattern("The Southern Cross", "Crux", 187, -60), new Pattern("Taurus", "Taurus", 68, 18),
        new Pattern("Gemini", "Gemini", 107, 24), new Pattern("Pegasus", "Pegasus", 350, 21), new Pattern("Boötes", "Boötes", 218, 28), new Pattern("Sagittarius", "Sagittarius", 280, -28), new Pattern("Virgo", "Virgo", 200, -4)};
    static final Body[] PLANETS = {Body.VENUS, Body.JUPITER, Body.MARS, Body.SATURN};

    /** One thing in the sky. Either a body or a pattern, or neither when it never gets dark. */
    public static final class Target {
        public final long time;
        public final boolean live;
        public final Body body;
        public final Pattern pattern;
        public final Spot spot;
        Target(long time, boolean live, Body body, Pattern pattern, Spot spot) { this.time = time; this.live = live; this.body = body; this.pattern = pattern; this.spot = spot; }

        public String name() { return pattern != null ? pattern.name : body != null ? nameOf(body) : ""; }
        public String where() { return Heavens.where(spot); }
    }

    static String nameOf(Body body) {
        switch (body) {
            case SUN: return "The Sun";
            case MOON: return "The Moon";
            case VENUS: return "Venus";
            case MARS: return "Mars";
            case JUPITER: return "Jupiter";
            default: return "Saturn";
        }
    }

    static double sunAltitude(long time, double lat, double lon) { return new Horizon(time, lat, lon).spot(Body.SUN).alt; }

    /** Now if stars are out, otherwise when they next come out. Where summer nights stay bright, the darkest moment. */
    static long whenDark(long now, double lat, double lon) {
        if (sunAltitude(now, lat, lon) < -8) return now;
        long darkest = now;
        double low = 90;
        for (long t = now; t < now + Heavens.DAY; t += 5 * Heavens.MINUTE) {
            double alt = sunAltitude(t, lat, lon);
            if (alt < -10) return t;
            if (alt < low) { low = alt; darkest = t; }
        }
        return low < -4 ? darkest : 0;
    }

    /** For the star map: a pattern if a good one is up, then whatever is brightest. */
    public static Target inTheStars(long now, double lat, double lon) {
        long time = whenDark(now, lat, lon);
        if (time == 0) return new Target(now, false, null, null, null);
        Horizon horizon = new Horizon(time, lat, lon);
        Target pattern = pattern(horizon, now, 25);
        if (pattern != null) return pattern;
        Target bright = bright(horizon, now, 10);
        return bright != null ? bright : new Target(time, time == now, null, null, null);
    }

    /** The easiest thing to enjoy: the brightest planet that is well up, then the Moon, then a pattern. */
    public static Target best(long now, double lat, double lon) {
        long time = whenDark(now, lat, lon);
        if (time == 0) return new Target(now, false, null, null, null);
        Horizon horizon = new Horizon(time, lat, lon);
        Target bright = bright(horizon, now, 15);
        if (bright != null) return bright;
        Target pattern = pattern(horizon, now, 25);
        if (pattern != null) return pattern;
        Target low = bright(horizon, now, 5);
        return low != null ? low : new Target(time, time == now, null, null, null);
    }

    private static Target bright(Horizon horizon, long now, double lowest) {
        Target best = null;
        double magnitude = 1.5;
        for (Body planet : PLANETS) {
            Spot spot = horizon.spot(planet);
            double mag = Heavens.magnitude(planet, horizon.time);
            if (spot.alt < lowest || mag >= magnitude) continue;
            magnitude = mag;
            best = new Target(horizon.time, horizon.time == now, planet, null, spot);
        }
        if (best != null) return best;
        Spot moon = horizon.spot(Body.MOON);
        return moon.alt >= lowest && Heavens.moonLit(horizon.time) > 0.02 ? new Target(horizon.time, horizon.time == now, Body.MOON, null, moon) : null;
    }

    private static Target pattern(Horizon horizon, long now, double lowest) {
        Target best = null;
        for (Pattern p : PATTERNS) {
            Spot spot = horizon.spot(p.at);
            if (spot.alt < lowest) continue;
            Target found = new Target(horizon.time, horizon.time == now, null, p, spot);
            // Orion and Scorpius are the ones everybody knows, so they win whenever they are well up.
            if (p.name.equals("Orion") || p.name.equals("Scorpius")) return found;
            // Half way up is easier on the neck, and on the map, than straight overhead.
            if (best == null || Math.abs(spot.alt - 50) < Math.abs(best.spot.alt - 50)) best = found;
        }
        return best;
    }
}
