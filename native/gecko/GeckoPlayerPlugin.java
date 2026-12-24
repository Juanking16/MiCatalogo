package com.juanking16.micatalogo;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GeckoPlayer")
public class GeckoPlayerPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            call.reject("URL no válida");
            return;
        }
        Intent intent = new Intent(getContext(), GeckoPlayerActivity.class);
        intent.putExtra("url", url);
        intent.putExtra("title", call.getString("title", "MiCatalogo"));
        getActivity().runOnUiThread(() -> {
            getActivity().startActivity(intent);
            call.resolve();
        });
    }
}
