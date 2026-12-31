package com.unite.astronomy;

import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.unite.astronomy.widget.UniteWidget;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoonWidgetPlugin.class);
        registerPlugin(AppSettingsPlugin.class);
        registerAds();
        // Theme.SplashScreen stays forever unless installSplashScreen runs.
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        followTextSize();
        UniteWidget.refreshAll(this);
    }

    /** Only a build with Google's ads has this part: see build.gradle. */
    private void registerAds() {
        try {
            registerPlugin(Class.forName("com.unite.astronomy.AdsPlugin").asSubclass(Plugin.class));
        } catch (ClassNotFoundException none) {
            // Then the page never asks for it either.
        }
    }

    /**
     * Left alone, the web view enlarges every word and nothing around it, so words outgrow their places. Making it the page's own
     * basic size instead lets the whole layout answer to it. Android restarts the screen when the person changes the size.
     */
    private void followTextSize() {
        Configuration phone = getResources().getConfiguration();
        // Double-size words on an enlarged display would leave two or three to a line.
        float scale = Math.min(phone.fontScale, Math.max(1, phone.screenWidthDp / 200f));
        WebSettings page = getBridge().getWebView().getSettings();
        page.setTextZoom(100);
        page.setDefaultFontSize(Math.round(16 * scale));
    }
}
