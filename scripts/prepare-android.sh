#!/usr/bin/env bash
set -euo pipefail

JAVA_DIR="android/app/src/main/java/com/juanking16/micatalogo"
mkdir -p "$JAVA_DIR"

python3 - <<'PY'
from pathlib import Path
import re

# Add Mozilla's Maven repository to the generated Android project.
repository = 'maven { url "https://maven.mozilla.org/maven2/" }'
root_build = Path("android/build.gradle")
root_text = root_build.read_text()

if "maven.mozilla.org/maven2" not in root_text:
    match = re.search(r"allprojects\s*\{\s*repositories\s*\{", root_text)
    if match:
        root_text = root_text[:match.end()] + "\n        " + repository + root_text[match.end():]
        root_build.write_text(root_text)
    else:
        settings = Path("android/settings.gradle")
        settings_text = settings.read_text()
        if "dependencyResolutionManagement" in settings_text:
            match = re.search(r"repositories\s*\{", settings_text)
            if not match:
                raise SystemExit("No se encontró repositories en settings.gradle")
            settings_text = settings_text[:match.end()] + "\n        " + repository + settings_text[match.end():]
            settings.write_text(settings_text)
        else:
            app_gradle = Path("android/app/build.gradle")
            app_text = app_gradle.read_text()
            app_text = "repositories { " + repository + " }\n" + app_text
            app_gradle.write_text(app_text)

# GeckoView 153 requires Android API 26; both test devices meet this.
variables = Path("android/variables.gradle")
variables_text = variables.read_text()
variables_text, changed = re.subn(r"(minSdkVersion\s*=\s*)24\b", r"\g<1>26", variables_text, count=1)
if changed == 0:
    variables_text, changed = re.subn(r"(minSdkVersion\s+)24\b", r"\g<1>26", variables_text, count=1)
if changed == 0 and not re.search(r"minSdkVersion\s*=?\s*26\b", variables_text):
    raise SystemExit("No se pudo establecer minSdkVersion 26")
variables.write_text(variables_text)

# Add GeckoView and a patched Guava version.
app_gradle = Path("android/app/build.gradle")
app_text = app_gradle.read_text()
dependencies = [
    'implementation "org.mozilla.geckoview:geckoview:153.0.20260810162159"',
    'implementation "com.google.guava:guava:33.7.2-android"'
]
missing = [dep for dep in dependencies if dep not in app_text]
if missing:
    match = re.search(r"dependencies\s*\{", app_text)
    if not match:
        raise SystemExit("No se encontró dependencies {} en app/build.gradle")
    app_text = app_text[:match.end()] + "\n    " + "\n    ".join(missing) + app_text[match.end():]

compile_block = """compileOptions {
        sourceCompatibility JavaVersion.VERSION_21
        targetCompatibility JavaVersion.VERSION_21
    }"""
if re.search(r"compileOptions\s*\{.*?\}", app_text, re.S):
    app_text = re.sub(r"compileOptions\s*\{.*?\}", compile_block, app_text, count=1, flags=re.S)
else:
    match = re.search(r"android\s*\{", app_text)
    if not match:
        raise SystemExit("No se encontró android {} en app/build.gradle")
    app_text = app_text[:match.end()] + "\n    " + compile_block + app_text[match.end():]
app_gradle.write_text(app_text)

# Register the native GeckoView Activity.
manifest = Path("android/app/src/main/AndroidManifest.xml")
manifest_text = manifest.read_text()
activity = '''        <activity
            android:name=".GeckoPlayerActivity"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout"
            android:exported="false"
            android:hardwareAccelerated="true"
            android:screenOrientation="sensorLandscape" />'''
if ".GeckoPlayerActivity" not in manifest_text:
    manifest_text = manifest_text.replace("</application>", activity + "\n    </application>")
if "android.permission.INTERNET" not in manifest_text:
    manifest_text = manifest_text.replace(
        "<application",
        '<uses-permission android:name="android.permission.INTERNET" />\n    <application',
        1
    )
manifest.write_text(manifest_text)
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

        final String pageTitle = title;
        getActivity().runOnUiThread(() -> {
            Intent intent = new Intent(getContext(), GeckoPlayerActivity.class);
            intent.putExtra("url", url);
            intent.putExtra("title", pageTitle);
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
        toolbar.addView(heading, new LinearLayout.LayoutParams(0, 48, 1));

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
