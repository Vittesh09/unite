package com.unite.astronomy.widget;

import static org.junit.Assert.assertNotNull;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.graphics.drawable.BitmapDrawable;
import android.os.Bundle;
import android.os.Looper;
import android.util.SizeF;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;

import com.unite.astronomy.MoonPhaseWidgetProvider;
import com.unite.astronomy.R;

import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

import java.util.ArrayList;
import java.util.Arrays;

/** Puts each widget on a pretend Home Screen, before the app has ever been opened, and waits for its picture. */
@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class OnHomeScreenTest {
    private void place(Class<? extends UniteWidget> type) throws Exception {
        Context context = RuntimeEnvironment.getApplication();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int id = Shadows.shadowOf(manager).createWidget(type, R.layout.widget);
        Bundle sizes = new Bundle();
        sizes.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 340);
        sizes.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 600);
        sizes.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120);
        sizes.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180);
        sizes.putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, new ArrayList<>(Arrays.asList(new SizeF(340, 180), new SizeF(600, 120))));
        manager.updateAppWidgetOptions(id, sizes);
        type.getDeclaredConstructor().newInstance().onUpdate(context, manager, new int[] {id});
        for (int i = 0; i < 100; i++) {
            Thread.sleep(50);
            Shadows.shadowOf(Looper.getMainLooper()).idle();
            View view = Shadows.shadowOf(manager).getViewFor(id);
            ImageView picture = view == null ? null : view.findViewById(R.id.widget_picture);
            // Creating it already draws one at the usual size. This waits for the one that fits the size given above.
            if (picture != null && picture.getDrawable() instanceof BitmapDrawable && ((BitmapDrawable) picture.getDrawable()).getBitmap().getWidth() >= 300) {
                assertNotNull(view.findViewById(R.id.widget_root).getContentDescription());
                return;
            }
        }
        throw new AssertionError(type.getSimpleName() + " never drew");
    }

    private void all() throws Exception {
        place(MoonPhaseWidgetProvider.class);
        place(SkyWidget.class);
        place(BestWidget.class);
        place(NextWidget.class);
    }

    @Test @Config(sdk = 35) public void newPhone() throws Exception { all(); }
    @Test @Config(sdk = 28) public void olderPhone() throws Exception { all(); }
}
