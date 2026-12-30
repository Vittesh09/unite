package com.unite.astronomy;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.graphics.Rect;
import android.view.MotionEvent;
import android.view.View;
import android.widget.FrameLayout;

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
}
