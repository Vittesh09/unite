package com.unite.astronomy.widget;

import android.app.PendingIntent;
import android.app.WallpaperColors;
import android.app.WallpaperManager;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.Log;
import android.util.SizeF;
import android.widget.RemoteViews;

import com.unite.astronomy.MainActivity;
import com.unite.astronomy.MoonPhaseWidgetProvider;
import com.unite.astronomy.R;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * A Home Screen widget drawn as one picture, so it can use the real sky and the app's own letters.
 * Android asks for a new one every half hour, which is as often as it allows. The sky turns 7° in that time.
 */
public abstract class UniteWidget extends AppWidgetProvider {
    public enum Kind {
        MOON(Painter.MOON, 160, 160), SKY(Painter.SKY, 340, 160), BEST(Painter.BEST, 340, 160), NEXT(Painter.NEXT, 160, 160);
        final Painter painter;
        final float w, h;
        Kind(Painter painter, float w, float h) { this.painter = painter; this.w = w; this.h = h; }
    }

    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();
    private static final Class<?>[] ALL = {MoonPhaseWidgetProvider.class, SkyWidget.class, BestWidget.class, NextWidget.class};
    private final Kind kind;

    protected UniteWidget(Kind kind) { this.kind = kind; }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent == null ? null : intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            onUpdate(context, manager, manager.getAppWidgetIds(new ComponentName(context, getClass())));
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        if (ids == null || ids.length == 0) return;
        // Off the main thread, so nothing stutters if Unite is open. The result is missing when this isn't a broadcast.
        PendingResult result = goAsync();
        Context app = context.getApplicationContext();
        WORK.execute(() -> {
            try { for (int id : ids) show(app, manager, id, kind); } finally { if (result != null) result.finish(); }
        });
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        onUpdate(context, manager, new int[] {id});
    }

    /** Asks every widget on the Home Screen to draw itself again. */
    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        for (Class<?> type : ALL) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, type));
            if (ids == null || ids.length == 0) continue;
            context.sendBroadcast(new Intent(context, type).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids));
        }
    }

    private static void show(Context context, AppWidgetManager manager, int id, Kind kind) {
        try {
            List<SizeF> sizes = sizes(manager.getAppWidgetOptions(id), kind);
            DisplayMetrics screen = context.getResources().getDisplayMetrics();
            // Android refuses a widget whose pictures take more than one and a half screens.
            double pixels = 0, most = 0.8 * 1.5 * screen.widthPixels * screen.heightPixels;
            for (SizeF s : sizes) pixels += s.getWidth() * s.getHeight();
            float density = (float) Math.min(Math.min(screen.density, 3), Math.sqrt(most / pixels));
            long now = System.currentTimeMillis();
            Map<SizeF, RemoteViews> views = new LinkedHashMap<>();
            for (SizeF s : sizes) views.put(s, view(context, id, kind, s.getWidth(), s.getHeight(), density, now));
            RemoteViews all;
            if (Build.VERSION.SDK_INT >= 31) all = new RemoteViews(views);
            // Before Android 12 there are two sizes: one lying down, one upright.
            else if (sizes.size() == 2) all = new RemoteViews(views.get(sizes.get(1)), views.get(sizes.get(0)));
            else all = views.get(sizes.get(0));
            manager.updateAppWidget(id, all);
        } catch (RuntimeException e) {
            // The last picture stays, which is better than an error on someone's Home Screen.
            Log.w("Unite", "Widget not drawn", e);
        }
    }

    private static List<SizeF> sizes(Bundle options, Kind kind) {
        Set<SizeF> sizes = new LinkedHashSet<>();
        if (options != null) {
            if (Build.VERSION.SDK_INT >= 31) {
                ArrayList<SizeF> given = options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
                if (given != null) for (SizeF s : given) if (s.getWidth() > 40 && s.getHeight() > 40 && sizes.size() < 4) sizes.add(s);
            }
            int narrow = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), broad = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH);
            int low = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), tall = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            if (sizes.isEmpty() && narrow > 40 && tall > 40) {
                sizes.add(new SizeF(narrow, tall));
                if (broad > 40 && low > 40) sizes.add(new SizeF(broad, low));
            }
        }
        if (sizes.isEmpty()) sizes.add(new SizeF(kind.w, kind.h));
        return new ArrayList<>(sizes);
    }

    private static RemoteViews view(Context context, int id, Kind kind, float w, float h, float density, long now) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        String[] said = {""};
        views.setImageViewBitmap(R.id.widget_picture, draw(context, kind, w, h, density, now, inkOnWallpaper(context), said));
        views.setContentDescription(R.id.widget_root, said[0]);
        Intent open = new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return views;
    }

    /** The picture itself. `said` gets the words for a screen reader. */
    static Bitmap draw(Context context, Kind kind, float w, float h, float density, long now, boolean darkInk, String[] said) {
        Bitmap picture = Bitmap.createBitmap(Math.max(1, Math.round(w * density)), Math.max(1, Math.round(h * density)), Bitmap.Config.ARGB_8888);
        float corner = 24;
        if (Build.VERSION.SDK_INT >= 31) corner = context.getResources().getDimension(android.R.dimen.system_app_widget_background_radius) / context.getResources().getDisplayMetrics().density;
        said[0] = kind.painter.paint(new Look(context, new Canvas(picture), w, h, density), WidgetPlace.of(context), now, corner, darkInk);
        return picture;
    }

    /** Whether the wallpaper is so light that dark words are easier to read on it. */
    private static boolean inkOnWallpaper(Context context) {
        if (Build.VERSION.SDK_INT < 27) return false;
        try {
            WallpaperColors colors = WallpaperManager.getInstance(context).getWallpaperColors(WallpaperManager.FLAG_SYSTEM);
            if (colors == null) return false;
            if (Build.VERSION.SDK_INT >= 31) return (colors.getColorHints() & WallpaperColors.HINT_SUPPORTS_DARK_TEXT) != 0;
            return Color.luminance(colors.getPrimaryColor().toArgb()) > 0.6;
        } catch (RuntimeException e) {
            return false;
        }
    }
}
