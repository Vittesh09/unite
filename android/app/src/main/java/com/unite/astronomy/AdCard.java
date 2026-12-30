package com.unite.astronomy;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.content.res.ResourcesCompat;

import com.google.android.gms.ads.nativead.AdChoicesView;
import com.google.android.gms.ads.nativead.MediaView;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdView;

/** One ad, set like the page around it: a story that fills the screen, or a small row. A swipe that starts on it still moves the page. */
@SuppressLint("ViewConstructor")
class AdCard extends FrameLayout {
    private static final int MOONLIGHT = Color.rgb(236, 230, 216);
    private static final int HAZE = Color.rgb(169, 175, 192);

    private final NativeAd ad;
    private final boolean row;
    private final View page;
    private final int slop;
    private NativeAdView view;
    private float text = 0;

    AdCard(Context context, NativeAd ad, boolean row, View page) {
        super(context);
        this.ad = ad;
        this.row = row;
        this.page = page;
        slop = ViewConfiguration.get(context).getScaledTouchSlop();
        setClickable(true);
        setSoundEffectsEnabled(false);
    }

    private int dp(float size) { return Math.round(size * getResources().getDisplayMetrics().density); }

    private TextView words(String words, float size, int color, int font, int lines) {
        TextView view = new TextView(getContext());
        view.setText(words);
        // The page has already followed the phone's text size.
        view.setTextSize(TypedValue.COMPLEX_UNIT_PX, dp(size * text));
        view.setTextColor(color);
        view.setTypeface(ResourcesCompat.getFont(getContext(), font));
        view.setMaxLines(lines);
        view.setEllipsize(TextUtils.TruncateAt.END);
        view.setVisibility(TextUtils.isEmpty(words) ? GONE : VISIBLE);
        return view;
    }

    private static LinearLayout.LayoutParams below(int space) {
        LinearLayout.LayoutParams place = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        place.topMargin = space;
        return place;
    }

    /** Draws the ad once, and again if the size of the text has changed. */
    void fill(float size) {
        if (size == text) return;
        text = size;
        removeAllViews();
        // The ad's own view goes, but the ad itself is kept.
        view = new NativeAdView(getContext());

        MediaView media = new MediaView(getContext());
        media.setImageScaleType(ImageView.ScaleType.FIT_CENTER);
        media.setMediaContent(ad.getMediaContent());
        if (row) round(media);

        TextView mark = words("Ad", 12, Color.BLACK, R.font.widget_strong, 1);
        GradientDrawable plate = new GradientDrawable();
        plate.setColor(MOONLIGHT);
        plate.setCornerRadius(dp(4));
        mark.setBackground(plate);
        mark.setPadding(dp(6), dp(1), dp(6), dp(1));

        TextView title = words(ad.getHeadline(), row ? 16 : 24, MOONLIGHT, row ? R.font.widget_strong : R.font.widget_title, row ? 2 : 3);
        TextView from = words(TextUtils.isEmpty(ad.getAdvertiser()) ? ad.getStore() : ad.getAdvertiser(), 12, HAZE, R.font.widget_text, 1);
        TextView about = words(ad.getBody(), 14, MOONLIGHT, R.font.widget_text, 3);
        TextView go = words(ad.getCallToAction(), 14, MOONLIGHT, R.font.widget_text, 1);
        go.setPaintFlags(go.getPaintFlags() | Paint.UNDERLINE_TEXT_FLAG);
        go.setGravity(Gravity.CENTER_VERTICAL);
        go.setMinHeight(dp(48));

        // Where a story names its source. Google's own mark sits at the end of the line, where nothing else can be tapped.
        AdChoicesView why = new AdChoicesView(getContext());
        LinearLayout source = new LinearLayout(getContext());
        source.setGravity(Gravity.CENTER_VERTICAL);
        source.addView(mark, below(0));
        LinearLayout.LayoutParams beside = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        beside.leftMargin = dp(8);
        // Left out, it would let go of the space that keeps the two marks apart.
        if (from.getVisibility() == GONE) from.setVisibility(INVISIBLE);
        source.addView(from, beside);
        source.addView(why, below(0));

        LinearLayout column = new LinearLayout(getContext());
        column.setOrientation(LinearLayout.VERTICAL);
        column.addView(title, below(0));
        LinearLayout.LayoutParams whole = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        whole.topMargin = dp(12);
        column.addView(source, whole);
        if (!row) column.addView(about, below(dp(12)));
        column.addView(go, below(row ? 0 : dp(12)));
        if (!row) column.setPadding(dp(20), dp(16), dp(20), 0);

        float shape = ad.getMediaContent() == null ? 0 : ad.getMediaContent().getAspectRatio();
        if (shape <= 0) shape = 1.91f;
        ViewGroup all;
        if (row) {
            LinearLayout line = new LinearLayout(getContext());
            float wide = Math.min(140, 140 * shape);
            line.addView(media, new LinearLayout.LayoutParams(dp(wide), dp(wide / shape)));
            LinearLayout.LayoutParams rest = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            rest.leftMargin = dp(16);
            line.addView(column, rest);
            all = line;
        } else all = new Stack(getContext(), media, column, shape);
        view.addView(all, new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        view.setAdChoicesView(why);
        view.setMediaView(media);
        view.setHeadlineView(title);
        view.setAdvertiserView(from);
        if (!row) view.setBodyView(about);
        view.setCallToActionView(go);
        view.setNativeAd(ad);
        addView(view, new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /** `seen` is the part that isn't under the clock or the bar below. */
    void put(float x, float y, int width, int height, Rect seen) {
        ViewGroup.LayoutParams size = getLayoutParams();
        if (size.width != width || size.height != height) {
            size.width = width;
            size.height = height;
            setLayoutParams(size);
        }
        setX(x);
        setY(y);
        setClipBounds(seen);
        setVisibility(VISIBLE);
    }

    void end() {
        if (getParent() instanceof ViewGroup) ((ViewGroup) getParent()).removeView(this);
        if (view != null) view.destroy();
        ad.destroy();
    }

    private float downX, downY;
    private boolean passing;

    /** A tap is the ad's. A finger that moves is the page's, from where it first landed. */
    @Override
    public boolean dispatchTouchEvent(MotionEvent event) {
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                Rect seen = getClipBounds();
                if (seen != null && !seen.contains((int) event.getX(), (int) event.getY())) return false;
                passing = false;
                downX = event.getRawX();
                downY = event.getRawY();
                break;
            case MotionEvent.ACTION_MOVE:
                if (!passing && Math.hypot(event.getRawX() - downX, event.getRawY() - downY) > slop) {
                    passing = true;
                    MotionEvent stop = MotionEvent.obtain(event);
                    stop.setAction(MotionEvent.ACTION_CANCEL);
                    super.dispatchTouchEvent(stop);
                    stop.recycle();
                    MotionEvent start = MotionEvent.obtain(event.getDownTime(), event.getDownTime(), MotionEvent.ACTION_DOWN, 0, 0, 0);
                    pass(start, downX, downY);
                }
                break;
            default:
        }
        if (!passing) return super.dispatchTouchEvent(event);
        // Only the first finger moves the page.
        if (event.getPointerCount() == 1) pass(MotionEvent.obtain(event), event.getRawX(), event.getRawY());
        return true;
    }

    private void pass(MotionEvent event, float rawX, float rawY) {
        int[] corner = new int[2];
        page.getLocationOnScreen(corner);
        event.setLocation(rawX - corner[0], rawY - corner[1]);
        page.dispatchTouchEvent(event);
        event.recycle();
    }

    /** The same corners as every tile in Unite. */
    private void round(View view) {
        float corner = dp(24);
        view.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View on, Outline outline) { outline.setRoundRect(0, 0, on.getWidth(), on.getHeight(), corner); }
        });
        view.setClipToOutline(true);
    }

    /** The picture in its own shape, never cut, edge to edge, with the words under it at the foot. The words are measured first, so a tall picture is what gives way. */
    private static class Stack extends ViewGroup {
        private final View picture, words;
        private final float shape;

        Stack(Context context, View picture, View words, float shape) {
            super(context);
            this.picture = picture;
            this.words = words;
            this.shape = shape;
            addView(picture);
            addView(words);
        }

        @Override
        protected void onMeasure(int widthSpec, int heightSpec) {
            int width = MeasureSpec.getSize(widthSpec), height = MeasureSpec.getSize(heightSpec);
            int room = Math.max(0, width - getPaddingLeft() - getPaddingRight());
            words.measure(MeasureSpec.makeMeasureSpec(room, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(height, MeasureSpec.AT_MOST));
            int tall = Math.min(Math.round(room / shape), Math.max(0, height - words.getMeasuredHeight()));
            int wide = Math.min(room, Math.round(tall * shape));
            picture.measure(MeasureSpec.makeMeasureSpec(wide, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(tall, MeasureSpec.EXACTLY));
            setMeasuredDimension(width, height);
        }

        @Override
        protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
            int width = right - left;
            int y = Math.max(0, bottom - top - picture.getMeasuredHeight() - words.getMeasuredHeight());
            int x = (width - picture.getMeasuredWidth()) / 2;
            picture.layout(x, y, x + picture.getMeasuredWidth(), y + picture.getMeasuredHeight());
            y += picture.getMeasuredHeight();
            words.layout(getPaddingLeft(), y, getPaddingLeft() + words.getMeasuredWidth(), y + words.getMeasuredHeight());
        }
    }
}
