#!/usr/bin/env bash
set -euo pipefail

APP_PACKAGE="com.juanking16.micatalogo"
JAVA_DIR="android/app/src/main/java/com/juanking16/micatalogo"
mkdir -p "$JAVA_DIR"

python3 - <<'PY'
from pathlib import Path
import re

root_build = Path("android/build.gradle")
text = root_build.read_text()
if "maven.mozilla.org/maven2" not in text:
    match = re.search(r"allprojects\s*\{\s*repositories\s*\{", text)
    repository = 'maven { url "https://maven.mozilla.org/maven2/" }'
    if match:
        text = text[:match.end()] + "\n        " + repository + text[match.end():]
    else:
        app_gradle = Path("android/app/build.gradle")
        app_text = app_gradle.read_text()
        if "dependencyResolutionManagement" in Path("android/settings.gradle").read_text():
            settings = Path("android/settings.gradle")
            settings_text = settings.read_text()
            match = re.search(r"repositories\s*\{", settings_text)
            if not match:
                raise SystemExit("No se encontró bloque repositories en settings.gradle")
            settings.write_text(settings_text[:match.end()] + "\n        " + repository + settings_text[match.end():])
        else:
            app_text = "repositories { " + repository + " }\n" + app_text
            app_gradle.write_text(app_text)
    root_build.write_text(text)

# GeckoView 162 trae AndroidX Core 1.19.1: requiere AGP 9.1 y compileSdk 37.
root_text = root_build.read_text()
root_text = root_text.replace("8.13.0", "9.1.0")
if "9.1.0" not in root_text:
    raise SystemExit("No se pudo actualizar Android Gradle Plugin a 9.1.0")
root_build.write_text(root_text)

wrapper = Path("android/gradle/wrapper/gradle-wrapper.properties")
wrapper_text = wrapper.read_text().replace("gradle-8.14.3-", "gradle-9.3.1-")
if "gradle-9.3.1-" not in wrapper_text:
    raise SystemExit("No se pudo actualizar Gradle Wrapper a 9.3.1")
wrapper.write_text(wrapper_text)

variables = Path("android/variables.gradle")
variables_text = variables.read_text()
variables_text, changed = re.subn(r"(compileSdkVersion\\s*=\\s*)36\\b", r"\\g<1>37", variables_text, count=1)
if changed == 0:
    variables_text, changed = re.subn(r"(compileSdkVersion\\s+)36\\b", r"\\g<1>37", variables_text, count=1)
if changed == 0:
    raise SystemExit("No se pudo actualizar compileSdkVersion a 37")
variables.write_text(variables_text)

app_gradle = Path("android/app/build.gradle")
text = app_gradle.read_text()
dependency = 'implementation "org.mozilla.geckoview:geckoview:162.0.20261218144139"'
if dependency not in text:
    match = re.search(r"dependencies\s*\{", text)
    if not match:
        raise SystemExit("No se encontró dependencies {} en android/app/build.gradle")
    text = text[:match.end()] + "\n    " + dependency + text[match.end():]

compile_block = """compileOptions {
        sourceCompatibility JavaVersion.VERSION_21
        targetCompatibility JavaVersion.VERSION_21
    }"""
if re.search(r"compileOptions\s*\{.*?\}", text, re.S):
    text = re.sub(r"compileOptions\s*\{.*?\}", compile_block, text, count=1, flags=re.S)
else:
    match = re.search(r"android\s*\{", text)
    if not match:
        raise SystemExit("No se encontró android {} en android/app/build.gradle")
    text = text[:match.end()] + "\n    " + compile_block + text[match.end():]
app_gradle.write_text(text)

manifest = Path("android/app/src/main/AndroidManifest.xml")
text = manifest.read_text()
activity = '''        <activity
            android:name=".GeckoPlayerActivity"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout"
            android:exported="false"
            android:hardwareAccelerated="true"
            android:screenOrientation="sensorLandscape" />'''
if ".GeckoPlayerActivity" not in text:
    text = text.replace("</application>", activity + "\n    </application>")
if 'android.permission.INTERNET' not in text:
    text = text.replace("<application", '<uses-permission android:name="android.permission.INTERNET" />\n    <application', 1)
manifest.write_text(text)
PY

cat > "$JAVA_DIR/GeckoPlayerPlugin.java" <<'JAVA'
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
        String title = call.getString("title");
        if (title == null || title.isEmpty()) title = "MiCatalogo";

        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            call.reject("URL no válida");
            return;
        }

        getActivity().runOnUiThread(() -> {
            Intent intent = new Intent(getContext(), GeckoPlayerActivity.class);
            intent.putExtra("url", url);
            intent.putExtra("title", title);
            getActivity().startActivity(intent);
            call.resolve();
        });
    }
}
JAVA

cat > "$JAVA_DIR/GeckoPlayerActivity.java" <<'JAVA'
package com.juanking16.micatalogo;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.graphics.Color;
import android.graphics.Typeface;

import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;

public class GeckoPlayerActivity extends Activity {
    private static GeckoRuntime runtime;
    private GeckoSession session;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        String url = getIntent().getStringExtra("url");
        String title = getIntent().getStringExtra("title");
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            finish();
            return;
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.BLACK);

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(20, 8, 16, 8);
        toolbar.setBackgroundColor(Color.rgb(18, 13, 29));

        TextView heading = new TextView(this);
        heading.setText(title == null ? "MiCatalogo" : title);
        heading.setTextColor(Color.WHITE);
        heading.setTextSize(16);
        heading.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        heading.setMaxLines(1);
        LinearLayout.LayoutParams headingParams =
            new LinearLayout.LayoutParams(0, 48, 1);
        toolbar.addView(heading, headingParams);

        Button close = new Button(this);
        close.setText("Cerrar");
        close.setTextColor(Color.WHITE);
        close.setOnClickListener(v -> finish());
        toolbar.addView(close);

        GeckoView geckoView = new GeckoView(this);
        geckoView.setFocusable(true);
        geckoView.setFocusableInTouchMode(true);

        root.addView(toolbar, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 56
        ));
        root.addView(geckoView, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1
        ));
        setContentView(root);

        if (runtime == null) {
            runtime = GeckoRuntime.create(getApplicationContext());
        }

        session = new GeckoSession();
        session.setContentDelegate(new GeckoSession.ContentDelegate() {});
        session.open(runtime);
        geckoView.setSession(session);
        session.loadUri(url);

        geckoView.requestFocus();
    }

    @Override
    protected void onDestroy() {
        if (session != null) {
            session.close();
            session = null;
        }
        super.onDestroy();
    }
}
JAVA

cat > "$JAVA_DIR/MainActivity.java" <<'JAVA'
package com.juanking16.micatalogo;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GeckoPlayerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
JAVA

echo "GeckoView nativo preparado."
