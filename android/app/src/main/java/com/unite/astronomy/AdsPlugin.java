package com.unite.astronomy;

import android.content.Context;
import android.graphics.Rect;
import android.os.Bundle;
import android.telephony.TelephonyManager;
import android.util.SparseArray;
import android.view.View;
import android.view.ViewGroup;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdLoader;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AgeRestrictedTreatment;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.VideoOptions;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdOptions;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

/**
 * Google's ads. Its rules want its own code to draw them, so each lies over the page where the page has left room, and moves with it.
 * Nothing starts, and Google hears nothing, until the page asks for the first ad.
 */
@CapacitorPlugin(name = "Ads")
public class AdsPlugin extends Plugin {
    /** Google's own units, which only ever give test ads. Real ones need an AdMob account and an app anyone can install. */
    private static final String NATIVE = "ca-app-pub-3940256099942544/2247696110";
    private static final String REWARD = "ca-app-pub-3940256099942544/5224354917";

    /** Where the law wants a consent page before any ad. There are no ads there until Unite has one. */
    private static final Set<String> NEEDS_CONSENT = new HashSet<>(Arrays.asList(
        "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT",
        "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH", "GP", "MQ", "GF", "RE", "YT", "MF", "AX", "GG", "JE", "IM", "GI"));
    private static final Set<String> ZONES = new HashSet<>(Arrays.asList(
        "Atlantic/Canary", "Atlantic/Madeira", "Atlantic/Azores", "Atlantic/Reykjavik", "Atlantic/Faroe", "Africa/Ceuta", "Asia/Nicosia", "Asia/Famagusta", "Arctic/Longyearbyen"));

    private final SparseArray<AdCard> cards = new SparseArray<>();
    private int count = 0;
    private boolean started = false;

    /** Any one sign of Europe is enough: the phone's own country, its SIM, its network or its clock. */
    private boolean mayAsk() {
        String zone = TimeZone.getDefault().getID();
        if (zone.startsWith("Europe/") || ZONES.contains(zone)) return false;
        if (needsConsent(Locale.getDefault().getCountry())) return false;
        TelephonyManager phone = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
        return phone == null || !(needsConsent(phone.getSimCountryIso()) || needsConsent(phone.getNetworkCountryIso()));
    }

    private static boolean needsConsent(String country) {
        return country != null && NEEDS_CONSENT.contains(country.toUpperCase(Locale.ROOT));
    }

    /** Unite is for 13 and over and doesn't ask anyone's age, so nothing is based on who they are. Google Play wants ads to suit the app's own rating, and 3+ there is G here. */
    private void start() {
        if (started) return;
        started = true;
        MobileAds.setRequestConfiguration(new RequestConfiguration.Builder()
            .setAgeRestrictedTreatment(AgeRestrictedTreatment.TEEN)
            .setPublisherPrivacyPersonalizationState(RequestConfiguration.PublisherPrivacyPersonalizationState.DISABLED)
            .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
            .build());
        Context app = getContext().getApplicationContext();
        new Thread(() -> MobileAds.initialize(app)).start();
    }

    private static AdRequest request() {
        Bundle plain = new Bundle();
        plain.putString("npa", "1");
        return new AdRequest.Builder().addNetworkExtrasBundle(com.google.ads.mediation.admob.AdMobAdapter.class, plain).build();
    }

    private static JSObject with(String key, Object value) {
        JSObject result = new JSObject();
        result.put(key, value);
        return result;
    }

    /** Fetches one ad and keeps it until the page has a place for it. */
    @PluginMethod
    public void load(PluginCall call) {
        boolean row = "row".equals(call.getString("spot"));
        if (!mayAsk()) { call.resolve(with("id", JSObject.NULL)); return; }
        getActivity().runOnUiThread(() -> {
            start();
            new AdLoader.Builder(getContext(), NATIVE)
                .forNativeAd((ad) -> {
                    // The row stays still: no films in it.
                    boolean film = ad.getMediaContent() != null && ad.getMediaContent().hasVideoContent();
                    if (getActivity().isDestroyed() || (row && film)) { ad.destroy(); call.resolve(with("id", JSObject.NULL)); return; }
                    int id = ++count;
                    cards.put(id, new AdCard(getContext(), ad, row, getBridge().getWebView()));
                    JSObject result = with("id", id);
                    if (ad.getMediaContent() != null) result.put("shape", ad.getMediaContent().getAspectRatio());
                    call.resolve(result);
                })
                .withAdListener(new AdListener() {
                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError problem) { call.resolve(with("id", JSObject.NULL)); }
                })
                .withNativeAdOptions(new NativeAdOptions.Builder()
                    .setVideoOptions(new VideoOptions.Builder().setStartMuted(true).build())
                    // Between stories a tall picture fills the space a story's would. Google says asking for one shape means fewer ads.
                    .setMediaAspectRatio(row ? NativeAdOptions.NATIVE_MEDIA_ASPECT_RATIO_ANY : NativeAdOptions.NATIVE_MEDIA_ASPECT_RATIO_PORTRAIT)
                    .build())
                .build().loadAd(request());
        });
    }

    /** Puts an ad on its box. Everything arrives in the page's own pixels. */
    @PluginMethod
    public void place(PluginCall call) {
        int id = call.getInt("id", 0);
        float x = call.getFloat("x", 0f), y = call.getFloat("y", 0f), width = call.getFloat("width", 0f), height = call.getFloat("height", 0f);
        float top = call.getFloat("top", 0f), bottom = call.getFloat("bottom", 0f), text = call.getFloat("text", 1f);
        getActivity().runOnUiThread(() -> {
            AdCard card = cards.get(id);
            View page = getBridge().getWebView();
            if (card != null && page.getParent() instanceof ViewGroup) {
                if (card.getParent() == null) ((ViewGroup) page.getParent()).addView(card, new ViewGroup.LayoutParams(0, 0));
                float dot = getContext().getResources().getDisplayMetrics().density;
                card.fill(text);
                card.put(page.getX() + x * dot, page.getY() + y * dot, Math.round(width * dot), Math.round(height * dot),
                    new Rect(0, Math.round(Math.max(0, top - y) * dot), Math.round(width * dot), Math.round(Math.min(height, bottom - y) * dot)));
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void hide(PluginCall call) {
        int id = call.getInt("id", 0);
        getActivity().runOnUiThread(() -> {
            AdCard card = cards.get(id);
            if (card != null) card.setVisibility(View.GONE);
            call.resolve();
        });
    }

    @PluginMethod
    public void drop(PluginCall call) {
        int id = call.getInt("id", 0);
        getActivity().runOnUiThread(() -> {
            AdCard card = cards.get(id);
            cards.remove(id);
            if (card != null) card.end();
            call.resolve();
        });
    }

    /** One ad someone chose to watch. Only Google says whether they saw enough of it. */
    @PluginMethod
    public void reward(PluginCall call) {
        if (!mayAsk()) { call.reject("No ads here"); return; }
        getActivity().runOnUiThread(() -> {
            start();
            RewardedAd.load(getContext(), REWARD, request(), new RewardedAdLoadCallback() {
                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError problem) { call.reject("No ad came"); }

                @Override
                public void onAdLoaded(@NonNull RewardedAd ad) {
                    if (getActivity().isDestroyed()) { call.reject("Closed"); return; }
                    boolean[] watched = { false };
                    ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                        @Override
                        public void onAdDismissedFullScreenContent() { call.resolve(with("watched", watched[0])); }

                        @Override
                        public void onAdFailedToShowFullScreenContent(@NonNull AdError problem) { call.reject("The ad didn't open"); }
                    });
                    ad.show(getActivity(), (item) -> watched[0] = true);
                }
            });
        });
    }

    @Override
    protected void handleOnDestroy() {
        for (int i = 0; i < cards.size(); i++) cards.valueAt(i).end();
        cards.clear();
        super.handleOnDestroy();
    }
}
