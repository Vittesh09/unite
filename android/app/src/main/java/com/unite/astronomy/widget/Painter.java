package com.unite.astronomy.widget;

import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

import androidx.core.graphics.PathParser;

import com.unite.astronomy.R;
import com.unite.astronomy.widget.Finder.Target;
import com.unite.astronomy.widget.Heavens.Body;
import com.unite.astronomy.widget.Heavens.Horizon;
import com.unite.astronomy.widget.Look.Line;
import com.unite.astronomy.widget.Look.Style;

import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Draws one widget. What it says is also returned, for people who listen to their screen. */
interface Painter {
    float WIDE = 250;

    String paint(Look look, WidgetPlace place, long now, float radius, boolean darkInk);

    /** 1. The Moon by itself on the wallpaper, or with the nights ahead on a card when there is room. */
    Painter MOON = (look, place, now, radius, darkInk) -> {
        double angle = Heavens.moonAngle(now);
        String name = Heavens.phaseName(angle), lit = lit(name, now);
        float south = place.lat < 0 ? 180 : 0;
        String said = name + ", " + lit + " lit";
        if (look.w < WIDE) {
            look.shadow = true;
            List<Line> lines = Arrays.asList(
                new Line(Style.NAME, darkInk ? Look.INK : Look.MOONLIGHT, said, name + ", " + lit));
            float words = look.height(lines);
            float size = Math.min(look.w - 8, look.h - words - 14);
            float top = Math.max(2, (look.h - size - words - 6) / 2);
            // With no card there is no edge to line up with, so it is all centred in its space.
            look.moon(look.w / 2, top + size / 2, size, angle, south);
            look.write(lines, 4, top + size + 6, look.w - 8, true);
            return said;
        }
        look.card(radius);
        String[] sign = Look.readLines(look.context, R.raw.widget_signs).get(Heavens.nakshatra(now)).split("\\|");
        Line title = new Line(Style.TITLE, Look.MOONLIGHT, said, name + ", " + lit);
        said += ", " + sign[0] + " nakshatra";
        // A low one has room for the name and the week, and nothing between them.
        boolean low = look.h < 96 + 38 * look.zoom;
        float below;
        if (low) {
            look.write(Arrays.asList(title), Look.MARGIN, 12, look.w - 2 * Look.MARGIN);
            below = 12 + 20 * look.zoom + 8;
        } else {
            look.write(Arrays.asList(title), Look.MARGIN, 16, look.w - 2 * Look.MARGIN);
            float line = 16 + 20 * look.zoom + 4;
            sign(look, sign[1], Look.MARGIN, line + (14 * look.zoom - 16) / 2);
            look.write(Arrays.asList(new Line(Style.TINY, Look.HAZE, "Moon in " + sign[0] + " nakshatra", sign[0] + " nakshatra", sign[0])), Look.MARGIN + 22, line, look.w - 2 * Look.MARGIN - 22);
            below = line + 14 * look.zoom + 8;
        }
        float days = 16 * look.zoom;
        float step = (look.w - 2 * Look.MARGIN + 8) / 7;
        float size = Math.min(Math.min(step - 8, 48), look.h - Look.BOTTOM - days - 6 - below);
        if (size < 12) return said;
        // A tall one shows tonight's Moon large in the space between.
        float space = look.h - Look.BOTTOM - days - 6 - size - below;
        if (space > 90) look.moon(look.w / 2, below + space / 2 - 4, Math.min(space - 28, look.w - 80), angle, south);
        // Moons and days are spread so the first moon stands on the same left edge as the words.
        float gap = (look.w - 2 * Look.MARGIN - 7 * size) / 6;
        SimpleDateFormat day = new SimpleDateFormat("EEE", Locale.ENGLISH);
        float y = look.h - Look.BOTTOM - days - 6 - size / 2;
        for (int i = 0; i < 7; i++) {
            long at = now + i * Heavens.DAY;
            float x = Look.MARGIN + size / 2 + i * (size + gap);
            look.moon(x, y, size, Heavens.moonAngle(at), south);
            Paint p = look.letters(i == 0 ? Style.STRONG : Style.SMALL, i == 0 ? Look.MOONLIGHT : Look.HAZE);
            p.setTextSize(Style.SMALL.size * look.zoom);
            p.setTextAlign(Paint.Align.CENTER);
            look.canvas.drawText(day.format(new Date(at)), x, look.h - Look.BOTTOM - days / 2 + 4 * look.zoom, p);
        }
        return said;
    };

    /** How much of the Moon is lit, worded as on the app's Home: only a Full Moon is all of it. */
    static String lit(String name, long time) { return Math.min(name.equals("Full Moon") ? 100 : 99, Math.round(Heavens.moonLit(time) * 100)) + "%"; }

    static void sign(Look look, String drawing, float x, float y) {
        Path path = PathParser.createPathFromPathData(drawing);
        Matrix m = new Matrix();
        m.setScale(0.16f, 0.16f);
        m.postTranslate(x, y);
        path.transform(m);
        look.canvas.drawPath(path, stroke(Look.HAZE, 1.2f));
    }

    static Paint stroke(int color, float width) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(width);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setColor(color);
        return p;
    }

    /** 2. The real stars over this place, with the land along the bottom. */
    Painter SKY = (look, place, now, radius, darkInk) -> {
        look.card(radius);
        Target target = Finder.inTheStars(now, place.lat, place.lon);
        String title = target.spot == null ? (target.live || target.time != now ? "The stars are out" : "No dark sky tonight") : target.name() + " is up";
        List<Line> lines = new ArrayList<>();
        lines.add(new Line(Style.STRONG, Look.MOONLIGHT, title));
        String second = target.live ? (target.spot == null ? "" : target.where()) : target.time == now ? "" : Look.later(look.context, now, target.time);
        if (!second.isEmpty()) lines.add(new Line(Style.SMALL, Look.HAZE, second, second.replace(" in the ", ", ")));
        float land = look.h - Look.BOTTOM - look.height(lines) - 2;
        double az = target.spot == null ? 180 : target.spot.az;
        double top = target.spot == null ? 62 : Math.max(62, Math.min(86, target.spot.alt + 15));
        Horizon horizon = new Horizon(target.time, place.lat, place.lon);
        double scale = land / (2 * Math.tan(Math.toRadians(top / 2)));
        // The whole pattern has to be in view, so the map shrinks until its highest star is.
        if (target.pattern != null) scale *= Stars.fit(look, horizon, az, scale, land, target.pattern);
        Stars.draw(look, horizon, az, look.w / 2, land, scale, target, look.w >= WIDE);
        look.writeLow(lines);
        return title + ". " + second;
    };

    /** 3. One big picture of the easiest thing to enjoy tonight. */
    Painter BEST = (look, place, now, radius, darkInk) -> {
        look.card(radius);
        Target target = Finder.best(now, place.lat, place.lon);
        boolean wide = look.w >= WIDE;
        List<Line> lines = new ArrayList<>();
        if (target.spot == null) {
            lines.add(new Line(Style.TITLE, Look.MOONLIGHT, target.time == now ? "No dark sky" : "Stars"));
            lines.add(new Line(Style.SMALL, Look.HAZE, target.time == now ? "Tonight" : Look.later(look.context, now, target.time)));
            float x = look.beside() ? look.w - look.h * 0.56f : look.w / 2, space = look.h - Look.BOTTOM - look.height(lines), size = look.beside() ? look.h * 0.7f : Math.min(space - 16, look.w * 0.6f);
            if (target.time == now) {
                look.glow(x, look.beside() ? look.h / 2 : space / 2 + 2, size * 0.7f, 0xFFC860, 0x80);
                look.dot(x, look.beside() ? look.h / 2 : space / 2 + 2, size / 2, 0xFFFFE2A0);
            }
            look.writeLow(lines);
            return lines.get(0).words[0];
        }
        lines.add(new Line(Style.TITLE, Look.MOONLIGHT, target.name(), target.name().replace("The ", "")));
        String where = target.where(), later = Look.later(look.context, now, target.time);
        if (target.live || wide) lines.add(new Line(Style.SMALL, Look.HAZE, where, where.replace(" in the ", ", ")));
        if (!target.live) lines.add(new Line(Style.SMALL, Look.HAZE, later));
        else if (wide && target.body != null) {
            long set = Heavens.sets(target.body, now, place.lat, place.lon);
            if (set > 0) lines.add(new Line(Style.SMALL, Look.HAZE, "Sets at " + Look.clock(look.context, set)));
        }
        float words = look.h - Look.BOTTOM - look.height(lines);
        // Beside the words when there is room, above them when there isn't.
        boolean beside = look.beside();
        float x = beside ? look.w - look.h * 0.56f : look.w / 2, y = beside ? look.h / 2 : (words + 4) / 2 + 3;
        float room = beside ? look.h * 0.76f : Math.min(words - 14, look.w * 0.62f);
        if (target.pattern != null) {
            Stars.portrait(look, new Horizon(target.time, place.lat, place.lon), target.pattern, x, y, beside ? look.h * 0.8f : Math.min(words - 20, look.w - 32));
        } else if (target.body == Body.MOON) {
            look.moon(x, y, room, Heavens.moonAngle(target.time), Stars.moonTurn(new Horizon(target.time, place.lat, place.lon)));
        } else {
            planet(look, target.body, x, y, room);
        }
        look.writeLow(lines);
        return target.name() + ". " + where + (target.live ? "" : ", " + later);
    };

    /** The pictures are 760 wide, with a ball of about 430, and Saturn's rings about 610. */
    static void planet(Look look, Body body, float x, float y, float room) {
        boolean saturn = body == Body.SATURN;
        int id = saturn ? R.drawable.widget_saturn : body == Body.JUPITER ? R.drawable.widget_jupiter : body == Body.MARS ? R.drawable.widget_mars : R.drawable.widget_venus;
        float width = saturn ? Math.min(room * 2.4f, look.beside() ? 1000 : (look.w - 16) * 760 / 610) : room * 760 / 440;
        look.picture(id, x, y, width);
    }

    /** 4. The next thing worth looking up for. */
    Painter NEXT = (look, place, now, radius, darkInk) -> {
        look.card(radius);
        WidgetEvent event = WidgetEvent.next(look.context, place, now);
        boolean wide = look.w >= WIDE;
        int nights = Look.nightsBetween(now, event.at);
        String when = nights <= 0 ? (Finder.sunAltitude(event.at, place.lat, place.lon) > 0 ? "Today" : "Tonight") : nights == 1 ? "Tomorrow" : "In " + nights + " days";
        String time = Look.clock(look.context, event.at);
        String date = new SimpleDateFormat("EEEE d MMMM", Locale.ENGLISH).format(new Date(event.at - 5 * Heavens.HOUR));
        List<Line> lines = new ArrayList<>();
        lines.add(new Line(Style.TITLE, Look.MOONLIGHT, when));
        lines.add(new Line(Style.SMALL, wide ? Look.MOONLIGHT : Look.HAZE, event.title, event.title.replace(" close to ", ", ")));
        if (wide) lines.add(new Line(Style.SMALL, Look.HAZE, nights > 1 ? date : event.where.isEmpty() ? time : event.where + ", " + time));
        float words = look.h - Look.BOTTOM - look.height(lines);
        event.draw(look, place, look.beside(), words);
        look.writeLow(lines);
        return when + ", " + event.title;
    };

    /** The star list, the lines between them, and the map they are drawn on. */
    final class Stars {
        private Stars() {}

        private static byte[] list;
        private static List<String> figures;

        /** Brightest first, 8 bytes each. See scripts/build-sky-data.mjs. The first 5000 reach past what the eye sees from a town. */
        private static synchronized ByteBuffer list(Look look) {
            if (list == null) {
                byte[] bytes = new byte[8 * 5000];
                int have = 0;
                try (InputStream in = look.context.getAssets().open("public/sky/stars.bin")) {
                    for (int n; have < bytes.length && (n = in.read(bytes, have, bytes.length - have)) > 0; ) have += n;
                } catch (IOException ignored) { /* It is part of the app, so it is always there. */ }
                list = Arrays.copyOf(bytes, have - have % 8);
            }
            return ByteBuffer.wrap(list).order(ByteOrder.LITTLE_ENDIAN);
        }

        private static synchronized List<String> figures(Look look) {
            if (figures == null) figures = Look.readLines(look.context, R.raw.widget_lines);
            return figures;
        }

        static double[] star(ByteBuffer b, int at) { return new double[] {b.getShort(at) / 32767.0, b.getShort(at + 2) / 32767.0, b.getShort(at + 4) / 32767.0}; }
        static double magnitude(ByteBuffer b, int at) { return (b.get(at + 6) & 255) / 25.0 - 2; }

        /** The same colours as starColor() in src/sky/catalogue.ts. */
        static int color(ByteBuffer b, int at) {
            double bv = (b.get(at + 7) & 255) / 100.0 - 0.5;
            return bv < 0 ? 0xFFA9C1FF : bv < 0.3 ? 0xFFD3E0FF : bv < 0.6 ? 0xFFFBF8FF : bv < 1 ? 0xFFFFF0D6 : bv < 1.5 ? 0xFFFFD9A0 : 0xFFFFB56B;
        }

        /** A flat map around one direction that keeps shapes true. */
        static final class Map {
            final double[] ahead, right, up;
            final double scale;
            final float x, y;
            Map(double[] ahead, double[] right, double[] up, double scale, float x, float y) { this.ahead = ahead; this.right = right; this.up = up; this.scale = scale; this.x = x; this.y = y; }

            float[] put(double[] v) {
                double front = 1 + Heavens.dot(v, ahead);
                if (front < 0.4) return null;
                double k = 2 * scale / front;
                return new float[] {x + (float) (k * Heavens.dot(v, right)), y - (float) (k * Heavens.dot(v, up))};
            }
        }

        static double[] mix(double[] a, double ka, double[] b, double kb) { return new double[] {a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb}; }

        static Map facing(Horizon h, double az, double scale, float x, float y) {
            double c = Math.cos(Math.toRadians(az)), s = Math.sin(Math.toRadians(az));
            return new Map(mix(h.north, c, h.east, s), mix(h.north, -s, h.east, c), h.up, scale, x, y);
        }

        /** How far the Moon's north leans to the right for someone standing here. */
        static float moonTurn(Horizon h) {
            double[] moon = h.direction(Body.MOON);
            Map map = facing(h, h.spot(Body.MOON).az, 1000, 0, 0);
            float[] a = map.put(moon), b = map.put(Heavens.unit(mix(moon, 1, new double[] {0, 0, 1}, 0.02)));
            return a == null || b == null ? 0 : (float) Math.toDegrees(Math.atan2(b[0] - a[0], a[1] - b[1]));
        }

        /** How much smaller the map must be to hold a pattern standing on `land`. */
        static double fit(Look look, Horizon h, double az, double scale, float land, Finder.Pattern pattern) {
            RectF box = new RectF(look.w / 2, land - 1, look.w / 2 + 1, land);
            lines(look, facing(h, az, scale, look.w / 2, land), pattern.lines, stroke(0, 0), box, h);
            double side = Math.max(look.w / 2 - box.left, box.right - look.w / 2);
            return Math.min(1, Math.min((land - 10) / (land - box.top), (look.w / 2 - 8) / side));
        }

        static void lines(Look look, Map map, String name, Paint paint, RectF box, Horizon h) {
            for (String figure : figures(look)) {
                String[] parts = figure.split("\\|");
                if (name != null && !parts[0].equals(name)) continue;
                Path path = new Path();
                for (int i = 1; i < parts.length; i++) {
                    String[] n = parts[i].split(" ");
                    boolean down = false;
                    for (int j = 0; j + 1 < n.length; j += 2) {
                        double[] v = Heavens.fixed(Double.parseDouble(n[j]), Double.parseDouble(n[j + 1]));
                        float[] p = h != null && Heavens.dot(v, h.up) < 0 ? null : map.put(v);
                        if (p == null || Math.abs(p[0] - look.w / 2) > look.w * 1.5) { down = false; continue; }
                        if (down) path.lineTo(p[0], p[1]); else path.moveTo(p[0], p[1]);
                        down = true;
                        if (box != null) box.union(p[0], p[1]);
                    }
                }
                look.canvas.drawPath(path, paint);
            }
        }

        static void stars(Look look, Map map, Horizon above, double faintest, float size) {
            ByteBuffer b = list(look);
            for (int at = 0; at + 8 <= b.capacity(); at += 8) {
                double mag = magnitude(b, at);
                if (mag > faintest) break;
                double[] v = star(b, at);
                double height = above == null ? 90 : Math.toDegrees(Math.asin(Heavens.clamp(Heavens.dot(v, above.up))));
                if (height < 0.5) continue;
                float[] p = map.put(v);
                if (p == null || p[0] < -5 || p[1] < -5 || p[0] > look.w + 5 || p[1] > look.h + 5) continue;
                int color = color(b, at);
                float r = size * (float) Math.max(0.32, 1.75 - 0.3 * mag);
                double shine = Math.min(1, Math.max(0.25, 1.15 - 0.16 * mag)) * Math.min(1, 0.35 + height / 14);
                if (mag < 1) look.glow(p[0], p[1], r * 4, color, (int) (0x55 * shine));
                look.dot(p[0], p[1], r, (color & 0xFFFFFF) | (int) (255 * shine) << 24);
            }
        }

        static void draw(Look look, Horizon h, double az, float x, float land, double scale, Target target, boolean named) {
            look.paint.setColor(Color.BLACK);
            // In a summer night that never gets dark there are no stars to show.
            boolean dark = target.spot != null || Heavens.dot(h.direction(Body.SUN), h.up) < -0.07;
            look.paint.setShader(new LinearGradient(0, 0, 0, land, dark ? new int[] {0xFF03050D, 0xFF0A1226, 0xFF1F2C4A} : new int[] {0xFF1B2A4E, 0xFF4A5C86, 0xFFC79A7E}, new float[] {0, 0.65f, 1}, Shader.TileMode.CLAMP));
            look.canvas.drawRect(0, 0, look.w, land, look.paint);
            look.paint.setShader(null);
            Map map = facing(h, az, scale, x, land);
            // A smaller map shows fewer of the faint ones, so it never turns into dust.
            if (dark) {
                stars(look, map, h, Math.max(3.6, Math.min(5.6, 5.6 + 2 * Math.log(scale / 78) / Math.log(2))), 1);
                lines(look, map, null, stroke(0x17ECE6D8, 0.8f), null, h);
            }
            RectF busy = new RectF();
            busy.setEmpty();
            if (target.pattern != null) {
                float[] middle = map.put(target.pattern.at);
                if (middle != null) busy.set(middle[0], middle[1], middle[0] + 1, middle[1] + 1);
                lines(look, map, target.pattern.lines, stroke(0xD9ECE6D8, 1), busy, h);
            }
            List<RectF> taken = new ArrayList<>();
            taken.add(busy);
            float[] moon = h.spot(Body.MOON).alt > 0 ? map.put(h.direction(Body.MOON)) : null;
            if (moon != null) {
                look.glow(moon[0], moon[1], 26, 0xFFE9C0, (int) (0x66 * Math.max(0.15, Heavens.moonLit(h.time))));
                look.moon(moon[0], moon[1], 12, Heavens.moonAngle(h.time), moonTurn(h));
                taken.add(new RectF(moon[0] - 9, moon[1] - 9, moon[0] + 9, moon[1] + 9));
            }
            int names = 0;
            for (Body planet : Finder.PLANETS) {
                double mag = Heavens.magnitude(planet, h.time);
                float[] p = h.spot(planet).alt > 1 ? map.put(h.direction(planet)) : null;
                if (p == null || mag > (dark ? 2 : -3)) continue;
                int color = planet == Body.MARS ? 0xFFFFA070 : planet == Body.SATURN ? 0xFFFFE6B0 : 0xFFFFF6E2;
                float r = (float) Math.max(1.3, 1.9 - 0.3 * mag);
                look.glow(p[0], p[1], r * 4, color, 0x60);
                look.dot(p[0], p[1], r, color);
                if (named && names < 2 && name(look, Finder.nameOf(planet), p, land, taken)) names++;
            }
            if (named && dark && names < 2) {
                double[] sirius = Heavens.fixed(101.287, -16.716);
                float[] p = Heavens.dot(sirius, h.up) > 0.05 ? map.put(sirius) : null;
                if (p != null) name(look, "Sirius", p, land, taken);
            }
            Path ground = new Path();
            ground.moveTo(0, look.h);
            for (float i = 0; i <= look.w + 3; i += 3) ground.lineTo(i, land - 1.5f - 2.2f * (float) Math.sin(i / 37) - 1.6f * (float) Math.sin(i / 13 + 1));
            ground.lineTo(look.w + 3, look.h);
            look.paint.setColor(Color.BLACK);
            look.canvas.drawPath(ground, look.paint);
        }

        /** Writes a name beside a light, unless it would run into something or off the edge. */
        private static boolean name(Look look, String name, float[] p, float land, List<RectF> taken) {
            Paint letters = look.letters(Style.SMALL, Look.HAZE);
            float width = letters.measureText(name);
            RectF box = new RectF(p[0] + 7, p[1] - 8 * look.zoom, p[0] + 9 + width, p[1] + 8 * look.zoom);
            if (p[0] < 4 || box.right > look.w - 8 || box.top < 4 || box.bottom > land - 3) return false;
            for (RectF other : taken) if (RectF.intersects(box, other)) return false;
            look.canvas.drawText(name, box.left + 1, p[1] + 4 * look.zoom, letters);
            taken.add(box);
            return true;
        }

        /** One pattern, filling a square of `size`, turned the way it stands in the sky. */
        static void portrait(Look look, Horizon h, Finder.Pattern pattern, float x, float y, float size) {
            double[] ahead = pattern.at;
            double[] up = Heavens.unit(mix(h.up, 1, ahead, -Heavens.dot(h.up, ahead)));
            double[] right = {ahead[1] * up[2] - ahead[2] * up[1], ahead[2] * up[0] - ahead[0] * up[2], ahead[0] * up[1] - ahead[1] * up[0]};
            // Measured once at any size, to learn how big it is and where its middle is.
            RectF box = new RectF(x, y, x + 0.01f, y + 0.01f);
            Paint unseen = stroke(0, 0);
            lines(look, new Map(ahead, right, up, 100, x, y), pattern.lines, unseen, box, null);
            float k = size / Math.max(box.width(), box.height());
            Map map = new Map(ahead, right, up, 100 * k, x - (box.centerX() - x) * k, y - (box.centerY() - y) * k);
            stars(look, map, null, 5.2, 1.25f);
            lines(look, map, pattern.lines, stroke(0x99ECE6D8, 1), null, null);
        }
    }
}
