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
    /** Google counts a picture's place as too small below this, either way. */
    static final int LEAST = 120;
    /** Google measures each part in whole dp, so one that ends on the ad's very edge can round to past it. The ad's own frame is this much larger than what it holds. */
    static final int EDGE = 4;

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
        float shape = ad.getMediaContent() == null ? 0 : ad.getMediaContent().getAspectRatio();
        if (shape <= 0) shape = 1.91f;
        // In the row a wide picture is lower than its place, and stays level with the title.
        media.setImageScaleType(row ? ImageView.ScaleType.FIT_START : ImageView.ScaleType.FIT_CENTER);
        media.setMediaContent(ad.getMediaContent());
        if (row) round(media, shape);

        TextView mark = words("Ad", 12, Color.BLACK, R.font.widget_strong, 1);
        GradientDrawable plate = new GradientDrawable();
        plate.setColor(MOONLIGHT);
        plate.setCornerRadius(dp(4));
        mark.setBackground(plate);
        mark.setPadding(dp(6), dp(1), dp(6), dp(1));

        TextView title = words(ad.getHeadline(), row ? 16 : 24, MOONLIGHT, row ? R.font.widget_strong : R.font.widget_title, row ? 2 : 3);
        boolean shop = TextUtils.isEmpty(ad.getAdvertiser());
        TextView from = words(shop ? ad.getStore() : ad.getAdvertiser(), 12, HAZE, R.font.widget_text, 1);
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
        // Google wants an app's icon shown whenever the ad brings one.
        ImageView badge = null;
        if (ad.getIcon() != null && ad.getIcon().getDrawable() != null) {
            badge = new ImageView(getContext());
            badge.setImageDrawable(ad.getIcon().getDrawable());
            LinearLayout.LayoutParams square = new LinearLayout.LayoutParams(dp(20), dp(20));
            square.leftMargin = dp(8);
            source.addView(badge, square);
        }
        LinearLayout.LayoutParams beside = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        beside.leftMargin = dp(8);
        // Left out, it would let go of the space that keeps the two marks apart.
        if (from.getVisibility() == GONE) from.setVisibility(INVISIBLE);
        source.addView(from, beside);
        // A set size: left to itself, it comes out empty and the mark isn't seen.
        LinearLayout.LayoutParams corner = new LinearLayout.LayoutParams(dp(24), dp(24));
        corner.leftMargin = dp(8);
        source.addView(why, corner);

        LinearLayout column = new LinearLayout(getContext());
        column.setOrientation(LinearLayout.VERTICAL);
        column.addView(title, below(0));
        LinearLayout.LayoutParams whole = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        whole.topMargin = dp(12);
        column.addView(source, whole);
        if (!row) column.addView(about, below(dp(12)));
        column.addView(go, below(row ? 0 : dp(12)));
        if (!row) column.setPadding(dp(20), dp(16), dp(20), 0);

        ViewGroup all;
        if (row) {
            LinearLayout line = new LinearLayout(getContext());
            line.addView(media, new LinearLayout.LayoutParams(dp(140), dp(rowPlace(shape))));
            LinearLayout.LayoutParams rest = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            rest.leftMargin = dp(16);
            line.addView(column, rest);
            all = line;
        } else all = new Stack(getContext(), media, column, about, shape, dp(LEAST));
        LayoutParams inner = new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        // A story already reaches both sides of the screen, and its words keep well inside.
        if (row) inner.setMargins(dp(EDGE), dp(EDGE), dp(EDGE), dp(EDGE)); else inner.bottomMargin = dp(EDGE);
        view.addView(all, inner);
        view.setAdChoicesView(why);
        view.setMediaView(media);
        view.setHeadlineView(title);
        if (shop) view.setStoreView(from); else view.setAdvertiserView(from);
        if (badge != null) view.setIconView(badge);
        if (!row) view.setBodyView(about);
        view.setCallToActionView(go);
        view.setNativeAd(ad);
        addView(view, new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /** How tall the picture's place is in the row, 140 wide. */
    static float rowPlace(float shape) { return Math.max(LEAST, Math.min(140, 140 / shape)); }

    /** `seen` is the part that isn't under the clock or the bar below. */
    void put(float x, float y, int width, int height, Rect seen) {
        if (row) {
            int edge = dp(EDGE);
            x -= edge;
            y -= edge;
            width += 2 * edge;
            height += 2 * edge;
            seen = new Rect(seen.left, seen.top == 0 ? 0 : seen.top + edge, seen.right + 2 * edge, seen.bottom + (seen.bottom == height - 2 * edge ? 2 : 1) * edge);
        }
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

    /** The same corners as every tile in Unite, on the picture itself: it sits at the top left of its place. */
    private void round(View view, float shape) {
        float corner = dp(24);
        view.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View on, Outline outline) { 
                float wide = Math.min(on.getWidth(), on.getHeight() * shape);
                outline.setRoundRect(0, 0, Math.round(wide), Math.round(wide / shape), corner);
            }
        });
        view.setClipToOutline(true);
    }

    /** The picture in its own shape, never cut, edge to edge, with the words under it at the foot. The words are measured first, so a tall picture is what gives way. If that leaves it too small for Google, the advertiser's few lines go instead. */
    static class Stack extends ViewGroup {
        private final View picture, words, extra;
        private final float shape;
        private final int least;

        Stack(Context context, View picture, View words, View extra, float shape, int least) {
            super(context);
            this.picture = picture;
            this.words = words;
            this.extra = extra;
            this.shape = shape;
            this.least = least;
            addView(picture);
            addView(words);
        }

        @Override
        protected void onMeasure(int widthSpec, int heightSpec) {
            int width = MeasureSpec.getSize(widthSpec), height = MeasureSpec.getSize(heightSpec);
            int room = Math.max(0, width - getPaddingLeft() - getPaddingRight());
            int across = MeasureSpec.makeMeasureSpec(room, MeasureSpec.EXACTLY), down = MeasureSpec.makeMeasureSpec(height, MeasureSpec.AT_MOST);
            words.measure(across, down);
            if (height - words.getMeasuredHeight() < least && extra.getVisibility() != GONE) {
                extra.setVisibility(GONE);
                words.measure(across, down);
            }
            int tall = Math.min(Math.max(least, Math.round(room / shape)), Math.max(0, height - words.getMeasuredHeight()));
            int wide = Math.min(room, Math.max(least, Math.round(tall * shape)));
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
