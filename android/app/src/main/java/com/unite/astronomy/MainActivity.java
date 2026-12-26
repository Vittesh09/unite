package com.unite.astronomy;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.unite.astronomy.widget.UniteWidget;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MoonWidgetPlugin.class);
        registerPlugin(AppSettingsPlugin.class);
        // Theme.SplashScreen stays forever unless installSplashScreen runs.
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        UniteWidget.refreshAll(this);
    }
}
