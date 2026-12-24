package com.juanking16.micatalogo;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GeckoPlayerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
