package com.unite.astronomy.widget;

/**
 * Where the Sun, Moon, planets and stars are, worked out on the phone without the app or a connection.
 * Directions are unit vectors in J2000 equatorial axes, like the star list. Short forms of the formulas in Meeus,
 * "Astronomical Algorithms", and JPL's "Approximate Positions of the Planets" (good from 1800 to 2050).
 * HeavensTest compares it with the app's own engine: within 0.1° for what is drawn.
 */
public final class Heavens {
    private Heavens() {}

    public static final long HOUR = 3_600_000L, DAY = 24 * HOUR, MINUTE = 60_000L;
    static final double RAD = Math.PI / 180;
    private static final double AU_KM = 149_597_870.7, EARTH_KM = 6378.14;

    public enum Body { SUN, MOON, VENUS, MARS, JUPITER, SATURN }

    /** Height above the horizon and compass direction, in degrees. */
    public static final class Spot {
        public final double alt, az;
        Spot(double alt, double az) { this.alt = alt; this.az = az; }
    }

    /** North, east and straight up at a place and moment. */
    public static final class Horizon {
        final double[] north, east, up;
        final long time;

        public Horizon(long time, double lat, double lon) {
            this.time = time;
            double t = centuries(time);
            double days = t * 36525;
            double sidereal = (280.46061837 + 360.98564736629 * days + 0.000387933 * t * t + lon) * RAD;
            double sinLat = Math.sin(lat * RAD), cosLat = Math.cos(lat * RAD), sin = Math.sin(sidereal), cos = Math.cos(sidereal);
            north = toJ2000(new double[] {-sinLat * cos, -sinLat * sin, cosLat}, t);
            east = toJ2000(new double[] {-sin, cos, 0}, t);
            up = toJ2000(new double[] {cosLat * cos, cosLat * sin, sinLat}, t);
        }

        /** Lifted a little near the horizon, as the air does. */
        public Spot spot(double[] v) {
            double alt = Math.asin(clamp(dot(v, up))) / RAD;
            double az = Math.atan2(dot(v, east), dot(v, north)) / RAD;
            if (alt > -1) alt += 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60;
            return new Spot(alt, (az + 360) % 360);
        }

        public Spot spot(Body body) { return spot(direction(body)); }

        /** As seen from this place. It matters for the Moon, which is close enough to shift by a degree. */
        double[] direction(Body body) {
            if (body != Body.MOON) return unit(position(body, time));
            double[] moon = moon(time);
            return unit(new double[] {moon[0] - up[0] * EARTH_KM, moon[1] - up[1] * EARTH_KM, moon[2] - up[2] * EARTH_KM});
        }
    }

    static double centuries(long time) { return (time / 86_400_000.0 - 10_957.5) / 36_525; }
    static double dot(double[] a, double[] b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    static double clamp(double v) { return Math.max(-1, Math.min(1, v)); }
    static double length(double[] v) { return Math.sqrt(dot(v, v)); }
    static double[] unit(double[] v) { double n = length(v); return new double[] {v[0] / n, v[1] / n, v[2] / n}; }
    static double turn(double degrees) { return ((degrees % 360) + 360) % 360; }

    public static double[] fixed(double ra, double dec) {
        return new double[] {Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)};
    }

    public static double apart(double[] a, double[] b) { return Math.acos(clamp(dot(unit(a), unit(b)))) / RAD; }

    /** Undoes the slow turning of the Earth's axis since 2000. */
    private static double[] toJ2000(double[] v, double t) {
        double zeta = (2306.2181 * t + 0.30188 * t * t) / 3600 * RAD, z = (2306.2181 * t + 1.09468 * t * t) / 3600 * RAD;
        double theta = (2004.3109 * t - 0.42665 * t * t) / 3600 * RAD;
        double[] a = rotateZ(v, -z);
        double c = Math.cos(theta), s = Math.sin(theta);
        double[] b = {c * a[0] + s * a[2], a[1], -s * a[0] + c * a[2]};
        return rotateZ(b, -zeta);
    }

    private static double[] rotateZ(double[] v, double angle) {
        double c = Math.cos(angle), s = Math.sin(angle);
        return new double[] {c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]};
    }

    /** From the plane of the Earth's orbit to the plane of its equator, both of J2000. */
    private static double[] tilt(double x, double y, double z) {
        double c = Math.cos(23.43928 * RAD), s = Math.sin(23.43928 * RAD);
        return new double[] {x, c * y - s * z, s * y + c * z};
    }

    /** Ecliptic longitude measured from the equinox of the day. */
    static double sunLongitude(long time) {
        double t = centuries(time), m = (357.52911 + 35999.05029 * t) * RAD;
        return turn(280.46646 + 36000.76983 * t + (1.914602 - 0.004817 * t) * Math.sin(m) + 0.019993 * Math.sin(2 * m) + 0.000289 * Math.sin(3 * m) - 0.00569);
    }

    private static final double[][] MOON_LON = {
        {6.288774, 0, 0, 1, 0}, {1.274027, 2, 0, -1, 0}, {0.658314, 2, 0, 0, 0}, {0.213618, 0, 0, 2, 0}, {-0.185116, 0, 1, 0, 0}, {-0.114332, 0, 0, 0, 2},
        {0.058793, 2, 0, -2, 0}, {0.057066, 2, -1, -1, 0}, {0.053322, 2, 0, 1, 0}, {0.045758, 2, -1, 0, 0}, {-0.040923, 0, 1, -1, 0}, {-0.034720, 1, 0, 0, 0},
        {-0.030383, 0, 1, 1, 0}, {0.015327, 2, 0, 0, -2}, {-0.012528, 0, 0, 1, 2}, {0.010980, 0, 0, 1, -2}, {0.010675, 4, 0, -1, 0}, {0.010034, 0, 0, 3, 0},
        {0.008548, 4, 0, -2, 0}, {-0.007888, 2, 1, -1, 0}, {-0.006766, 2, 1, 0, 0}, {-0.005163, 1, 0, -1, 0}, {0.004987, 1, 1, 0, 0}, {0.004036, 2, -1, 1, 0}};
    private static final double[][] MOON_LAT = {
        {5.128122, 0, 0, 0, 1}, {0.280602, 0, 0, 1, 1}, {0.277693, 0, 0, 1, -1}, {0.173237, 2, 0, 0, -1}, {0.055413, 2, 0, -1, 1}, {0.046271, 2, 0, -1, -1},
        {0.032573, 2, 0, 0, 1}, {0.017198, 0, 0, 2, 1}, {0.009266, 2, 0, 1, -1}, {0.008822, 0, 0, 2, -1}, {0.008216, 2, -1, 0, -1}};
    private static final double[][] MOON_FAR = {
        {-20905.355, 0, 0, 1, 0}, {-3699.111, 2, 0, -1, 0}, {-2955.968, 2, 0, 0, 0}, {-569.925, 0, 0, 2, 0}, {246.158, 2, 0, -2, 0}, {-204.586, 2, -1, 0, 0}, {-170.733, 2, 0, 1, 0}, {-152.138, 2, -1, -1, 0}};

    private static double terms(double[][] list, double t, boolean cosine) {
        double d = 297.8501921 + 445267.1114034 * t, m = 357.5291092 + 35999.0502909 * t, a = 134.9633964 + 477198.8675055 * t, f = 93.2720950 + 483202.0175233 * t;
        double sum = 0;
        for (double[] k : list) {
            double angle = (k[1] * d + k[2] * m + k[3] * a + k[4] * f) * RAD;
            sum += k[0] * (cosine ? Math.cos(angle) : Math.sin(angle));
        }
        return sum;
    }

    /** Ecliptic longitude measured from the equinox of the day. */
    static double moonLongitude(long time) {
        double t = centuries(time);
        return turn(218.3164477 + 481267.88123421 * t - 0.0015786 * t * t + terms(MOON_LON, t, false));
    }

    /** From the middle of the Earth, in km. */
    private static double[] moon(long time) {
        double t = centuries(time), far = 385000.56 + terms(MOON_FAR, t, true);
        double lon = (moonLongitude(time) - 1.396971 * t) * RAD, lat = terms(MOON_LAT, t, false) * RAD;
        return tilt(far * Math.cos(lat) * Math.cos(lon), far * Math.cos(lat) * Math.sin(lon), far * Math.sin(lat));
    }

    /** Size of orbit, how stretched, tilt, mean longitude, perihelion and node, each with its change a century. */
    private static final double[] EARTH = {1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0};
    private static final double[] VENUS = {0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418};
    private static final double[] MARS = {1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343};
    private static final double[] JUPITER = {5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106};
    private static final double[] SATURN = {9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794};

    private static double[] elements(Body body) {
        switch (body) {
            case VENUS: return VENUS;
            case MARS: return MARS;
            case JUPITER: return JUPITER;
            default: return SATURN;
        }
    }

    /** From the Sun, in astronomical units. */
    private static double[] orbit(double[] e, double t) {
        double a = e[0] + e[1] * t, ecc = e[2] + e[3] * t, inc = (e[4] + e[5] * t) * RAD, mean = e[6] + e[7] * t, peri = e[8] + e[9] * t, node = e[10] + e[11] * t;
        double m = turn(mean - peri) * RAD, w = (peri - node) * RAD, n = node * RAD, anomaly = m;
        for (int i = 0; i < 8; i++) anomaly -= (anomaly - ecc * Math.sin(anomaly) - m) / (1 - ecc * Math.cos(anomaly));
        double x = a * (Math.cos(anomaly) - ecc), y = a * Math.sqrt(1 - ecc * ecc) * Math.sin(anomaly);
        double cw = Math.cos(w), sw = Math.sin(w), cn = Math.cos(n), sn = Math.sin(n), ci = Math.cos(inc), si = Math.sin(inc);
        return tilt((cw * cn - sw * sn * ci) * x + (-sw * cn - cw * sn * ci) * y, (cw * sn + sw * cn * ci) * x + (-sw * sn + cw * cn * ci) * y, sw * si * x + cw * si * y);
    }

    /** From the middle of the Earth, in astronomical units. */
    static double[] position(Body body, long time) {
        double t = centuries(time);
        if (body == Body.MOON) { double[] m = moon(time); return new double[] {m[0] / AU_KM, m[1] / AU_KM, m[2] / AU_KM}; }
        double[] earth = orbit(EARTH, t);
        if (body == Body.SUN) return new double[] {-earth[0], -earth[1], -earth[2]};
        double[] e = elements(body), p = orbit(e, t);
        // Light left the planet a little while ago.
        double far = length(new double[] {p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]});
        p = orbit(e, t - far * 0.0057755183 / 36525);
        return new double[] {p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]};
    }

    /** How bright a planet looks. Smaller is brighter. */
    public static double magnitude(Body body, long time) {
        double[] geo = position(body, time), sun = position(Body.SUN, time);
        double[] helio = {geo[0] - sun[0], geo[1] - sun[1], geo[2] - sun[2]};
        double r = length(helio), far = length(geo), i = apart(geo, helio), size = 5 * Math.log10(r * far);
        switch (body) {
            case VENUS: return -4.40 + size + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i;
            case MARS: return -1.52 + size + 0.016 * i;
            case JUPITER: return -9.40 + size + 0.005 * i;
            case SATURN: {
                double rings = Math.abs(dot(unit(geo), fixed(40.589, 83.537)));
                return -8.88 + size + 0.044 * i - 2.60 * rings + 1.25 * rings * rings;
            }
            default: return -10;
        }
    }

    /** Degrees the Moon is ahead of the Sun: 0 new, 90 first quarter, 180 full, 270 last quarter. */
    public static double moonAngle(long time) { return turn(moonLongitude(time) - sunLongitude(time)); }

    /** How much of the Moon's face is lit, 0 to 1. */
    public static double moonLit(long time) { return (1 + Math.cos(Math.PI - apart(position(Body.MOON, time), position(Body.SUN, time)) * RAD)) / 2; }

    /** Same names and limits as phaseName() in src/astro/ephemeris.ts. */
    public static String phaseName(double angle) {
        if (angle < 6.5 || angle > 353.5) return "New Moon";
        if (Math.abs(angle - 90) < 6.5) return "First quarter";
        if (Math.abs(angle - 180) < 6.5) return "Full Moon";
        if (Math.abs(angle - 270) < 6.5) return "Last quarter";
        if (angle < 90) return "Waxing crescent";
        if (angle < 180) return "Waxing gibbous";
        return angle < 270 ? "Waning gibbous" : "Waning crescent";
    }

    /** Which of the 27 nakshatras the Moon is in, from 0. The same Lahiri offset as src/pro/nakshatra.ts. */
    public static int nakshatra(long time) {
        double offset = 23.8571 + 50.2788 / 3600 * centuries(time) * 100;
        return (int) (turn(moonLongitude(time) - offset) / (360.0 / 27)) % 27;
    }

    /** What to call a direction. The same words as whereIs() in src/astro/tonight-line.ts. */
    public static String where(Spot s) {
        if (s.alt >= 65) return "Almost overhead";
        String[] points = {"north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"};
        String point = points[(int) Math.round(s.az / 45) % 8];
        return (s.alt >= 35 ? "High in the " : s.alt >= 18 ? "In the " : "Low in the ") + point;
    }

    /** The next time it goes below the horizon within a day, or 0. */
    public static long sets(Body body, long from, double lat, double lon) {
        double before = new Horizon(from, lat, lon).spot(body).alt;
        for (long t = from + 5 * MINUTE; t <= from + DAY; t += 5 * MINUTE) {
            double alt = new Horizon(t, lat, lon).spot(body).alt;
            if (before > 0 && alt <= 0) return t - Math.round(5 * MINUTE * (alt / (alt - before)));
            before = alt;
        }
        return 0;
    }
}
