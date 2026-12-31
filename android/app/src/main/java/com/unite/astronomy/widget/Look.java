package com.unite.astronomy.widget;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.TextPaint;
import android.text.TextUtils;
import android.text.format.DateFormat;

import androidx.core.content.res.ResourcesCompat;

import com.unite.astronomy.R;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** What every widget shares: the app's colours and letters, one left margin, and the Moon. Sizes are in dp. */
final class Look {
    static final int MOONLIGHT = 0xFFECE6D8, HAZE = 0xFFA9AFC0, INK = 0xFF14161D;
    static final float MARGIN = 16, BOTTOM = 14;

    enum Style {
        /** Small, so the sky leads. NAME goes under the single Moon, TINY is for the nakshatra. The same sizes as Look.swift on iPhone. */
        TITLE(16, 20), STRONG(14, 18), SMALL(12, 16), NAME(12, 16), TINY(11, 14);
        final float size, line;
        Style(float size, float line) { this.size = size; this.line = line; }
    }

    static final class Line {
        final Style style;
        final int color;
        /** The same thing in fewer and fewer words. The first that fits is used. */
        final String[] words;
        Line(Style style, int color, String... words) { this.style = style; this.color = color; this.words = words; }
    }

    final Context context;
    final Canvas canvas;
    final float w, h;
    final float density;
    /** Follows the phone's text size, within what a widget can hold. */
    final float zoom;
    final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    boolean shadow;

    Look(Context context, Canvas canvas, float w, float h, float density) {
        this.context = context;
        this.canvas = canvas;
        this.w = w;
        this.h = h;
        this.density = density;
        zoom = Math.max(1, Math.min(1.3f, context.getResources().getConfiguration().fontScale));
        canvas.scale(density, density);
    }

    void card(float radius) {
        Path shape = new Path();
        shape.addRoundRect(new RectF(0, 0, w, h), radius, radius, Path.Direction.CW);
        paint.setColor(Color.BLACK);
        canvas.drawPath(shape, paint);
        canvas.clipPath(shape);
    }

    TextPaint letters(Style style, int color) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        int font = style == Style.TITLE ? R.font.widget_title : style == Style.STRONG || style == Style.NAME ? R.font.widget_strong : R.font.widget_text;
        Typeface face = null;
        try { face = ResourcesCompat.getFont(context, font); } catch (RuntimeException ignored) { /* The phone's own letters will do. */ }
        if (face != null) p.setTypeface(face);
        p.setTextSize(style.size * zoom);
        p.setColor(color);
        if (shadow) p.setShadowLayer(5, 0, 1, color == MOONLIGHT || color == HAZE || color == 0xFFE3E3E6 ? 0xB0000000 : 0x66FFFFFF);
        return p;
    }

    static float height(Style style, float zoom) { return style.line * zoom; }

    float height(List<Line> lines) {
        float sum = 0;
        for (Line line : lines) sum += line.style.line * zoom;
        return sum;
    }

    /** Stacks lines down from `top`, all on one left edge. */
    void write(List<Line> lines, float left, float top, float width) { write(lines, left, top, width, false); }

    void write(List<Line> lines, float left, float top, float width, boolean centred) {
        for (Line line : lines) {
            TextPaint p = letters(line.style, line.color);
            String words = line.words[line.words.length - 1];
            for (String option : line.words) if (p.measureText(option) * 0.92f <= width) { words = option; break; }
            // A narrow widget gets slightly smaller letters before it loses any words.
            float wide = p.measureText(words);
            if (wide > width) p.setTextSize(p.getTextSize() * Math.max(0.8f, width / wide * 0.99f));
            words = TextUtils.ellipsize(words, p, width, TextUtils.TruncateAt.END).toString();
            Paint.FontMetrics m = p.getFontMetrics();
            float box = line.style.line * zoom;
            float start = centred ? left + (width - p.measureText(words)) / 2 : left;
            canvas.drawText(words, start, top + (box - (m.descent - m.ascent)) / 2 - m.ascent, p);
            top += box;
        }
    }

    /** At the bottom left. Returns where the words start. */
    float writeLow(List<Line> lines) {
        float top = h - BOTTOM - height(lines);
        write(lines, MARGIN, top, w - MARGIN - 12);
        return top;
    }

    void glow(float x, float y, float radius, int color, int strength) {
        paint.setColor(Color.BLACK);
        paint.setShader(new RadialGradient(x, y, radius, (color & 0xFFFFFF) | strength << 24, color & 0xFFFFFF, Shader.TileMode.CLAMP));
        canvas.drawCircle(x, y, radius, paint);
        paint.setShader(null);
    }

    void dot(float x, float y, float radius, int color) {
        paint.setColor(color);
        canvas.drawCircle(x, y, radius, paint);
    }

    /** Room for a picture beside the words. When there isn't, it goes above them. */
    boolean beside() { return w >= Painter.WIDE && h < w * 0.72f; }

    /** A picture from the drawables, `width` wide, with its middle at x, y. */
    void picture(int id, float x, float y, float width) {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inScaled = false;
        Bitmap image = BitmapFactory.decodeResource(context.getResources(), id, options);
        if (image == null) return;
        float height = width * image.getHeight() / image.getWidth();
        paint.setColor(Color.BLACK);
        canvas.drawBitmap(image, null, new RectF(x - width / 2, y - height / 2, x + width / 2, y + height / 2), paint);
    }

    /** The Moon with its middle at x, y. `turn` is in degrees, clockwise. */
    void moon(float x, float y, float size, double angle, float turn) {
        Bitmap disc = moonDisc(context, Math.max(8, Math.round(size * density)), angle);
        if (disc == null) return;
        canvas.save();
        canvas.rotate(turn, x, y);
        paint.setColor(Color.BLACK);
        canvas.drawBitmap(disc, null, new RectF(x - size / 2, y - size / 2, x + size / 2, y + size / 2), paint);
        canvas.restore();
    }

    private static Bitmap moonPhoto;

    /** The near side from a real photo map, lit for its phase. The same shading as src/ui/moon-disc.ts. */
    private static synchronized Bitmap moonDisc(Context context, int size, double angle) {
        if (moonPhoto == null) {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = 2;
            try (InputStream in = context.getAssets().open("public/images/moon.webp")) {
                moonPhoto = BitmapFactory.decodeStream(in, null, options);
            } catch (IOException e) {
                return null;
            }
            if (moonPhoto == null) return null;
        }
        Bitmap disc = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        new Canvas(disc).drawBitmap(moonPhoto, null, new Rect(0, 0, size, size), new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG));
        int[] pixels = new int[size * size];
        disc.getPixels(pixels, 0, size, 0, 0, size, size);
        double phase = Math.toRadians(angle), sunX = Math.sin(phase), sunZ = -Math.cos(phase), r = size / 2.0;
        for (int y = 0; y < size; y++) {
            double ny = (y + 0.5 - r) / r;
            for (int x = 0; x < size; x++) {
                double nx = (x + 0.5 - r) / r, r2 = nx * nx + ny * ny;
                int i = y * size + x;
                if (r2 >= 1) { pixels[i] = 0; continue; }
                double light = Math.min(1, Math.max(0, nx * sunX + Math.sqrt(1 - r2) * sunZ) * 2.4);
                double level = 0.045 + 1.2 * Math.sqrt(light);
                int c = pixels[i];
                // The last pixel fades, so the edge is smooth on any wallpaper.
                int alpha = (int) (Color.alpha(c) * Math.min(1, (1 - Math.sqrt(r2)) * r));
                pixels[i] = Color.argb(alpha, shade(Color.red(c) * level), shade(Color.green(c) * level * 0.985), shade(Color.blue(c) * level * 0.95));
            }
        }
        disc.setPixels(pixels, 0, size, 0, 0, size, size);
        return disc;
    }

    private static int shade(double v) { return (int) Math.max(0, Math.min(255, Math.round(v))); }

    static List<String> readLines(Context context, int raw) {
        List<String> lines = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(context.getResources().openRawResource(raw), StandardCharsets.UTF_8))) {
            for (String line; (line = reader.readLine()) != null; ) lines.add(line);
        } catch (IOException ignored) { /* It is part of the app, so it is always there. */ }
        return lines;
    }

    /** By the phone's own 12 or 24-hour clock, written as the app writes it. */
    static String clock(Context context, long time) {
        boolean whole = DateFormat.is24HourFormat(context);
        String text = new SimpleDateFormat(whole ? "HH:mm" : "h:mm a", Locale.ENGLISH).format(new Date(time));
        return whole ? text : text.toLowerCase(Locale.ENGLISH);
    }

    /** Whole days from one night to another. Until 5 in the morning it is still last evening's night. */
    static int nightsBetween(long from, long to) { return (int) Math.round((night(to) - night(from)) / (double) Heavens.DAY); }

    private static long night(long time) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(time - 5 * Heavens.HOUR);
        c.set(Calendar.HOUR_OF_DAY, 12);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** When something seen later can be seen: "Tonight, 7:15 pm", or "Tomorrow, 1:10 am" in the small hours. */
    static String later(Context context, long now, long time) {
        return (nightsBetween(now, time) == 0 ? "Tonight, " : "Tomorrow, ") + clock(context, time);
    }
}
