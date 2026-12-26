package com.unite.astronomy.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import android.content.Context;
import android.graphics.Bitmap;

import com.unite.astronomy.widget.UniteWidget.Kind;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

import java.io.File;
import java.io.FileOutputStream;
import java.util.TimeZone;

/** Draws every widget with Android's own drawing code. The pictures land in build/widgets, to be looked at. */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 35)
public class PicturesTest {
    private static final long NIGHT = 1798300800000L;
    private static final File OUT = new File("build/widgets");
    private Context context;

    @Before
    public void place() {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Kolkata"));
        OUT.mkdirs();
        context = RuntimeEnvironment.getApplication();
        put(19.08f, 72.88f, "[{\"title\":\"Moon close to Jupiter\",\"where\":\"Low in the east\",\"at\":1798390800000,\"art\":\"Moon+Jupiter\"}]");
    }

    private void put(float lat, float lon, String events) { WidgetPlace.saved(context).edit().putFloat("lat", lat).putFloat("lon", lon).putString("events", events).commit(); }

    private void draw(String name, Kind kind, float w, float h, long now, boolean ink) throws Exception {
        String[] said = {""};
        Bitmap picture = UniteWidget.draw(context, kind, w, h, 3, now, ink, said);
        assertFalse(name, said[0].isEmpty());
        try (FileOutputStream out = new FileOutputStream(new File(OUT, name + ".png"))) { picture.compress(Bitmap.CompressFormat.PNG, 100, out); }
        System.out.println(name + ": " + said[0]);
    }

    @Test
    public void bothSizesOfEach() throws Exception {
        for (Kind kind : Kind.values()) {
            draw(kind + "-wide", kind, 364, 174, NIGHT, false);
            draw(kind + "-small", kind, 174, 174, NIGHT, false);
        }
        draw("MOON-small-ink", Kind.MOON, 174, 174, NIGHT, true);
    }

    /** The Moon by itself stands in the middle of its space, with its words in the middle below. */
    @Test
    public void singleMoonIsCentred() throws Exception {
        for (float[] size : new float[][] {{174, 174}, {130, 220}, {220, 130}, {112, 112}, {240, 240}}) {
            draw("MOON-" + (int) size[0] + "x" + (int) size[1], Kind.MOON, size[0], size[1], NIGHT + 9 * Heavens.DAY, false);
            Bitmap picture = UniteWidget.draw(context, Kind.MOON, size[0], size[1], 3, NIGHT, false, new String[1]);
            int w = picture.getWidth(), h = picture.getHeight(), top = h, bottom = 0;
            for (int y = 0; y < h; y++) {
                int left = -1, right = -1;
                for (int x = 0; x < w; x++) if (picture.getPixel(x, y) >>> 24 > 250) { if (left < 0) left = x; right = x; }
                if (left < 0) continue;
                top = Math.min(top, y);
                bottom = y;
                // Rows through the middle of the disc. Letters differ too much from side to side to measure this way.
                if (y > h * 0.3 && y < h * 0.4) assertEquals(w / 2.0, (left + right + 1) / 2.0, 2);
            }
            assertEquals("top and bottom at " + size[0], top, h - bottom, 30);
        }
    }

    @Test
    public void otherShapes() throws Exception {
        for (Kind kind : Kind.values()) {
            draw(kind + "-narrow", kind, 130, 220, NIGHT, false);
            draw(kind + "-low", kind, 330, 112, NIGHT, false);
            draw(kind + "-large", kind, 364, 380, NIGHT, false);
        }
    }

    @Test
    public void otherTimesAndPlaces() throws Exception {
        long noon = NIGHT - 9 * Heavens.HOUR;
        for (Kind kind : new Kind[] {Kind.SKY, Kind.BEST}) {
            draw(kind + "-noon-wide", kind, 364, 174, noon, false);
            draw(kind + "-noon-small", kind, 174, 174, noon, false);
            draw(kind + "-dawn", kind, 364, 174, NIGHT + 8 * Heavens.HOUR, false);
            draw(kind + "-june", kind, 364, 174, NIGHT + 172 * Heavens.DAY, false);
        }
        draw("BEST-april", Kind.BEST, 364, 174, NIGHT + 260 * Heavens.DAY, false);
        put(-33.87f, 151.21f, "[]");
        TimeZone.setDefault(TimeZone.getTimeZone("Australia/Sydney"));
        draw("SKY-sydney", Kind.SKY, 364, 174, NIGHT - 5 * Heavens.HOUR, false);
        draw("MOON-sydney", Kind.MOON, 174, 174, NIGHT - 5 * Heavens.HOUR, false);
        draw("NEXT-alone", Kind.NEXT, 364, 174, NIGHT - 5 * Heavens.HOUR, false);
        for (String art : new String[] {"Mars", "Saturn", "solar", "lunar"}) {
            put(19.08f, 72.88f, "[{\"title\":\"" + art + "\",\"where\":\"\",\"at\":1799010000000,\"art\":\"" + art + "\"}]");
            draw("NEXT-" + art, Kind.NEXT, 174, 174, NIGHT, false);
        }
        put(69.65f, 18.96f, "[]");
        draw("SKY-midnight-sun", Kind.SKY, 364, 174, 1813752000000L, false);
        draw("BEST-midnight-sun", Kind.BEST, 364, 174, 1813752000000L, false);
    }

    @Test
    @Config(sdk = 28)
    public void anOlderPhone() throws Exception { draw("SKY-android-9", Kind.SKY, 364, 174, NIGHT, false); }
}
