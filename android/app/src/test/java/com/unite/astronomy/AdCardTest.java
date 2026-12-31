package com.unite.astronomy;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.graphics.Rect;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;

import com.google.android.gms.ads.MediaContent;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdView;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** An ad must never hold on to a swipe: that belongs to the page beneath. */
@RunWith(RobolectricTestRunner.class)
@org.robolectric.annotation.GraphicsMode(org.robolectric.annotation.GraphicsMode.Mode.NATIVE)
public class AdCardTest {
    private final List<String> page = new ArrayList<>();
    private final List<String> ad = new ArrayList<>();
    private AdCard card;

    /** Notes what it is told. */
    private View listener(List<String> notes) {
        return new View(RuntimeEnvironment.getApplication()) {
            @Override
            public boolean dispatchTouchEvent(MotionEvent event) {
                notes.add(MotionEvent.actionToString(event.getActionMasked()).replace("ACTION_", "") + " " + Math.round(event.getY()));
                return true;
            }
        };
    }

    @Before
    public void lay() {
        Context context = RuntimeEnvironment.getApplication();
        FrameLayout all = new FrameLayout(context);
        View below = listener(page);
        all.addView(below, new FrameLayout.LayoutParams(400, 800));
        card = new AdCard(context, null, false, below);
        card.addView(listener(ad), new FrameLayout.LayoutParams(400, 600));
        all.addView(card, new FrameLayout.LayoutParams(400, 600));
        card.put(0, 100, 400, 600, new Rect(0, 0, 400, 500));
        all.measure(View.MeasureSpec.makeMeasureSpec(400, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(800, View.MeasureSpec.EXACTLY));
        all.layout(0, 0, 400, 800);
    }

    private boolean touch(int action, float y) {
        MotionEvent event = MotionEvent.obtain(0, 10, action, 50, y, 0);
        boolean taken = card.dispatchTouchEvent(event);
        event.recycle();
        return taken;
    }

    @Test
    public void aTapIsTheAds() {
        touch(MotionEvent.ACTION_DOWN, 200);
        touch(MotionEvent.ACTION_MOVE, 201);
        touch(MotionEvent.ACTION_UP, 201);
        assertEquals(Arrays.asList("DOWN 200", "MOVE 201", "UP 201"), ad);
        assertTrue(page.isEmpty());
    }

    @Test
    public void aSwipeIsThePages() {
        touch(MotionEvent.ACTION_DOWN, 400);
        touch(MotionEvent.ACTION_MOVE, 300);
        touch(MotionEvent.ACTION_MOVE, 200);
        touch(MotionEvent.ACTION_UP, 200);
        assertEquals(Arrays.asList("DOWN 400", "CANCEL 300"), ad);
        assertEquals(Arrays.asList("DOWN 400", "MOVE 300", "MOVE 200", "UP 200"), page);
    }

    @Test
    public void whatLiesUnderTheBarIsNotTheAds() {
        assertEquals(false, touch(MotionEvent.ACTION_DOWN, 550));
        assertTrue(ad.isEmpty());
    }

    @Test
    public void thePictureIsNeverTooSmallForGoogle() {
        for (float shape : new float[] { 0.5f, 1, 1.5f, 1.91f, 3 }) assertTrue(AdCard.rowPlace(shape) >= 120);
        Context context = RuntimeEnvironment.getApplication();
        for (float shape : new float[] { 0.5f, 1, 1.91f, 3 }) for (int height : new int[] { 320, 420, 700 }) {
            View picture = new View(context), extra = new View(context);
            android.widget.LinearLayout words = new android.widget.LinearLayout(context);
            words.setOrientation(android.widget.LinearLayout.VERTICAL);
            words.addView(new View(context), new android.widget.LinearLayout.LayoutParams(300, 190));
            words.addView(extra, new android.widget.LinearLayout.LayoutParams(300, 60));
            AdCard.Stack all = new AdCard.Stack(context, picture, words, extra, shape, 120);
            all.measure(View.MeasureSpec.makeMeasureSpec(320, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY));
            assertTrue(picture.getMeasuredWidth() >= 120 && picture.getMeasuredHeight() >= 120);
            assertTrue(picture.getMeasuredHeight() + words.getMeasuredHeight() <= height);
        }
    }

    /** An ad with nothing behind it but its words and the shape of its picture. */
    private static NativeAd made(float shape, String title, String advertiser, boolean pictured) {
        MediaContent media = (MediaContent) java.lang.reflect.Proxy.newProxyInstance(MediaContent.class.getClassLoader(), new Class<?>[] { MediaContent.class }, (self, method, with) ->
            method.getName().equals("getAspectRatio") ? (Object) shape : method.getReturnType() == boolean.class ? (Object) false : method.getReturnType() == float.class ? (Object) 0f : null);
        NativeAd.Image icon = !pictured ? null : new NativeAd.Image() {
            @Override public double getScale() { return 1; }
            @Override public android.graphics.drawable.Drawable getDrawable() { return new android.graphics.drawable.ColorDrawable(0xff00ff00); }
            @Override public android.net.Uri getUri() { return null; }
        };
        return new NativeAd() {
            @Override public String getHeadline() { return title; }
            @Override public List<Image> getImages() { return new ArrayList<>(); }
            @Override public String getBody() { return "Something the advertiser says about this thing, at some length, so that it takes up more than one line of the card."; }
            @Override public Image getIcon() { return icon; }
            @Override public String getCallToAction() { return "Install"; }
            @Override public String getAdvertiser() { return advertiser; }
            @Override public Double getStarRating() { return null; }
            @Override public String getStore() { return "Google Play"; }
            @Override public String getPrice() { return null; }
            @Override public AdChoicesInfo getAdChoicesInfo() { return null; }
            @Override public boolean isCustomMuteThisAdEnabled() { return false; }
            @Override public List<com.google.android.gms.ads.MuteThisAdReason> getMuteThisAdReasons() { return new ArrayList<>(); }
            @Override public void muteThisAd(com.google.android.gms.ads.MuteThisAdReason why) {}
            @Override public void setMuteThisAdListener(com.google.android.gms.ads.MuteThisAdListener then) {}
            @Override public android.os.Bundle getExtras() { return new android.os.Bundle(); }
            @Override public void destroy() {}
            @Override public void setUnconfirmedClickListener(UnconfirmedClickListener then) {}
            @Override public void cancelUnconfirmedClick() {}
            @Override public void enableCustomClickGesture() {}
            @Override public boolean isCustomClickGestureEnabled() { return false; }
            @Override public void recordCustomClickGesture() {}
            @Override public void performClick(android.os.Bundle with) {}
            @Override public boolean recordImpression(android.os.Bundle with) { return false; }
            @Override public void reportTouchEvent(android.os.Bundle with) {}
            @Override public MediaContent getMediaContent() { return media; }
            @Override public com.google.android.gms.ads.ResponseInfo getResponseInfo() { return null; }
            @Override public void setOnPaidEventListener(com.google.android.gms.ads.OnPaidEventListener then) {}
            @Override protected void recordEvent(android.os.Bundle with) {}
            @Override public long getPlacementId() { return 0; }
            @Override public void setPlacementId(long id) {}
            @Override protected Object zza() { return com.google.android.gms.dynamic.ObjectWrapper.wrap(new Object()); }
        };
    }

    private static void leaves(View view, int x, int y, List<Object[]> all) {
        if (view.getVisibility() == View.GONE) return;
        if (!(view instanceof android.widget.LinearLayout || view instanceof AdCard.Stack || view instanceof NativeAdView)) { all.add(new Object[] { view, x, y }); return; }
        android.view.ViewGroup group = (android.view.ViewGroup) view;
        for (int i = 0; i < group.getChildCount(); i++) {
            View child = group.getChildAt(i);
            // Google's own layer over the whole ad.
            if (view instanceof NativeAdView && child.getClass() == FrameLayout.class) continue;
            leaves(child, x + child.getLeft(), y + child.getTop(), all);
        }
    }

    /** Google's test: each part's place and size in whole dp, against the ad's own. */
    private static String outside(float density, float wide, int tall, boolean row, float text, float shape, String title, String advertiser, boolean pictured) {
        Context context = RuntimeEnvironment.getApplication();
        context.getResources().getDisplayMetrics().density = density;
        FrameLayout all = new FrameLayout(context);
        AdCard card = new AdCard(context, made(shape, title, advertiser, pictured), row, all);
        all.addView(card, new FrameLayout.LayoutParams(0, 0));
        card.fill(text);
        card.put(20.3f * density, 300.7f, Math.round(wide * density), Math.round(tall * density), new Rect(0, 0, Math.round(wide * density), Math.round(tall * density)));
        all.measure(View.MeasureSpec.makeMeasureSpec(1440, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(3200, View.MeasureSpec.EXACTLY));
        all.layout(0, 0, 1440, 3200);
        View ad = card.getChildAt(0);
        List<Object[]> parts = new ArrayList<>();
        leaves(ad, 0, 0, parts);
        StringBuilder wrong = new StringBuilder();
        for (Object[] part : parts) {
            View view = (View) part[0];
            int x = Math.round((int) part[1] / density), y = Math.round((int) part[2] / density);
            int right = x + Math.round(view.getMeasuredWidth() / density), bottom = y + Math.round(view.getMeasuredHeight() / density);
            if (x < 0 || y < 0 || right > Math.round(ad.getMeasuredWidth() / density) || bottom > Math.round(ad.getMeasuredHeight() / density))
                wrong.append(view.getClass().getSimpleName()).append(' ').append(view instanceof android.widget.TextView ? ((android.widget.TextView) view).getText() : "").append(' ')
                    .append(x).append(',').append(y).append(' ').append(right).append(',').append(bottom).append(" in ").append(Math.round(ad.getMeasuredWidth() / density)).append('x').append(Math.round(ad.getMeasuredHeight() / density)).append("; ");
        }
        return wrong.toString();
    }

    @Test
    public void nothingReachesPastTheAdsOwnFrame() {
        List<String> wrong = new ArrayList<>();
        for (float density : new float[] { 2, 2.625f, 2.75f, 3, 3.5f }) for (float text : new float[] { 1, 1.15f, 1.3f, 1.6f }) for (float shape : new float[] { 0.56f, 1, 1.91f })
            for (String title : new String[] { "Test Ad : Google Ads", "A longer title that needs both of its lines to be read" }) for (String from : new String[] { null, "An advertiser with a long name" })
                for (float wide : new float[] { 280, 352.7f, 371.43f, 390.2f }) for (boolean pictured : new boolean[] { false, true }) {
                    // The page's row is 9.25rem tall.
                    String row = outside(density, wide, Math.round(148 * text), true, text, shape, title, from, pictured);
                    if (!row.isEmpty()) wrong.add("row " + density + " " + wide + " x" + text + " " + shape + ": " + row);
                    String story = outside(density, wide + 40, 640, false, text, shape, title, from, pictured);
                    if (!story.isEmpty()) wrong.add("story " + density + " " + wide + " x" + text + " " + shape + ": " + story);
                }
        assertEquals(wrong.size() + " outside, such as " + (wrong.isEmpty() ? "" : wrong.get(0) + wrong.get(wrong.size() - 1)), 0, wrong.size());
    }
}
