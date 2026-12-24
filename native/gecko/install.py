from pathlib import Path

root = Path("android")
package_dir = root / "app/src/main/java/com/juanking16/micatalogo"
package_dir.mkdir(parents=True, exist_ok=True)

for name in ("MainActivity.java", "GeckoPlayerPlugin.java", "GeckoPlayerActivity.java"):
    source = Path("native/gecko") / name
    (package_dir / name).write_text(source.read_text(encoding="utf-8"), encoding="utf-8")

gradle = root / "app/build.gradle"
text = gradle.read_text(encoding="utf-8")
if "org.mozilla.geckoview:geckoview-arm64-v8a" not in text:
    text += """

repositories {
    google()
    mavenCentral()
    maven { url 'https://maven.mozilla.org/maven2/' }
}

dependencies {
    implementation('org.mozilla.geckoview:geckoview-arm64-v8a:149.0.20260330092855') {
        // MiCatalogo no utiliza la integración opcional con ExoPlayer.
        exclude group: 'org.mozilla.geckoview', module: 'geckoview-exoplayer2'
    }
}
"""
gradle.write_text(text, encoding="utf-8")

manifest = root / "app/src/main/AndroidManifest.xml"
text = manifest.read_text(encoding="utf-8")
if 'xmlns:tools=' not in text:
    text = text.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ', 1)
if 'tools:overrideLibrary=' not in text:
    text = text.replace('<application', '<uses-sdk tools:overrideLibrary="org.mozilla.geckoview,org.mozilla.geckoview.thirdparty" />\n    <application', 1)
else:
    text = text.replace('tools:overrideLibrary="org.mozilla.geckoview"', 'tools:overrideLibrary="org.mozilla.geckoview,org.mozilla.geckoview.thirdparty"')
activity = """
        <activity
            android:name=".GeckoPlayerActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="false"
            android:screenOrientation="sensor"
            android:hardwareAccelerated="true" />
"""
if ".GeckoPlayerActivity" not in text:
    text = text.replace("</application>", activity + "\n    </application>")
manifest.write_text(text, encoding="utf-8")
print("GeckoView nativo instalado en el proyecto Android.")
