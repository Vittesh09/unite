package com.unite.astronomy;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoonWidgetPlugin.class);
        registerPlugin(ScreenGuardPlugin.class);
        registerPlugin(AppSettingsPlugin.class);
        // Theme.SplashScreen stays forever unless installSplashScreen runs.
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        MoonPhaseWidgetProvider.refreshAll(this);
    }
}
