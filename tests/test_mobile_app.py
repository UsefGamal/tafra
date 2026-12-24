"""Guards for the phase 3 phone app config (mobile/)."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "mobile" / "capacitor.config.json").read_text(encoding="utf-8"))


def test_app_is_standalone():
    # No server.url: the app runs from the files bundled in the APK.
    assert "url" not in CONFIG.get("server", {})
    assert CONFIG["webDir"] == "dist"


def test_app_id_stays_the_same():
    # Changing it would install a second app instead of updating this one.
    assert CONFIG["appId"] == "com.usefgamal.fitnessos"


def test_no_plain_http():
    assert CONFIG["android"]["allowMixedContent"] is False
    assert CONFIG["server"].get("cleartext", False) is False


ANDROID = ROOT / "mobile" / "android" / "app" / "src" / "main"
MANIFEST = (ANDROID / "AndroidManifest.xml").read_text(encoding="utf-8")
MAIN = (ANDROID / "java" / "com" / "usefgamal" / "fitnessos" / "AppActivity.java").read_text(encoding="utf-8")


def test_phase4_plugins_are_registered():
    # Capacitor only finds an app's own plugins when AppActivity registers them.
    for plugin in ("RestTimerPlugin", "WidgetPlugin", "HealthPlugin"):
        assert f"registerPlugin({plugin}.class)" in MAIN


def test_manifest_declares_the_phase4_pieces():
    assert 'android:name=".timer.RestTimerService"' in MANIFEST
    assert 'android:foregroundServiceType="specialUse"' in MANIFEST
    assert "PROPERTY_SPECIAL_USE_FGS_SUBTYPE" in MANIFEST
    assert 'android:name=".widget.TodayWidget"' in MANIFEST
    # Health Connect refuses apps that can't explain their data use.
    assert "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" in MANIFEST
    assert "android.intent.action.VIEW_PERMISSION_USAGE" in MANIFEST


def test_no_internet_permission():
    """Offline app (pentest, 3 Dec 2026): INTERNET is removed, even if a plugin's manifest adds it."""
    lines = [line for line in MANIFEST.splitlines() if 'android.permission.INTERNET"' in line]
    assert lines and all('tools:node="remove"' in line for line in lines)
    assert "ACCESS_NETWORK_STATE" not in MANIFEST
    assert 'xmlns:tools="http://schemas.android.com/tools"' in MANIFEST


def test_health_permissions_are_only_what_the_app_uses():
    health = sorted(line.split('"')[1] for line in MANIFEST.splitlines() if "android.permission.health." in line)
    assert health == [
        # Optional, each can be refused: daily activity, sleep and recovery.
        "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
        # Optional, its own switch: heart rate for each set of a workout.
        "android.permission.health.READ_HEART_RATE",
        "android.permission.health.READ_RESTING_HEART_RATE",
        "android.permission.health.READ_SLEEP",
        "android.permission.health.READ_STEPS",
        # Required: weigh-ins in, workouts out.
        "android.permission.health.READ_WEIGHT",
        "android.permission.health.WRITE_EXERCISE",
    ]


# The classes a home-screen widget layout may use (RemoteViews' whitelist).
# Anything else, even a plain <View>, makes the launcher show "Can't load widget".
REMOTE_VIEWS_OK = {
    "FrameLayout", "LinearLayout", "RelativeLayout", "GridLayout",
    "AnalogClock", "Button", "Chronometer", "ImageButton", "ImageView", "ProgressBar", "TextView",
    "ViewFlipper", "ListView", "GridView", "StackView", "AdapterViewFlipper",
}  # fmt: skip


def test_widget_layouts_only_use_remote_views_classes():
    import re

    for layout in (ANDROID / "res" / "layout").glob("widget_*.xml"):
        tags = set(
            re.findall(r"<([A-Za-z][\w.]*)", re.sub(r"<!--.*?-->", "", layout.read_text(encoding="utf-8"), flags=re.S))
        )
        assert tags <= REMOTE_VIEWS_OK, f"{layout.name} uses {sorted(tags - REMOTE_VIEWS_OK)}"


# ── Phase 11: release builds and backups (E1-S3, E8-S1) ──────────────────

import subprocess  # noqa: E402
import xml.etree.ElementTree as ET  # noqa: E402

RES_XML = ANDROID / "res" / "xml"
RES_XML_28 = ANDROID / "res" / "xml-v28"  # Android 9-11 backup rules
GRADLE = (ROOT / "mobile" / "android" / "app" / "build.gradle").read_text(encoding="utf-8")


def test_progress_photos_never_go_to_android_backup():
    # Android 12+ (cloud backup and device transfer) and Android 11-.
    assert 'android:dataExtractionRules="@xml/data_extraction_rules"' in MANIFEST
    assert 'android:fullBackupContent="@xml/backup_rules"' in MANIFEST
    rules = ET.parse(RES_XML / "data_extraction_rules.xml").getroot()
    for section in ("cloud-backup", "device-transfer"):
        excludes = [(e.get("domain"), e.get("path")) for e in rules.find(section).findall("exclude")]
        assert ("file", "progress-photos/") in excludes, section
        assert ("file", "exercise-media/") in excludes, section
    legacy = ET.parse(RES_XML_28 / "backup_rules.xml").getroot()
    kept_out = [(e.get("domain"), e.get("path")) for e in legacy.findall("exclude")]
    assert ("file", "progress-photos/") in kept_out
    assert ("file", "exercise-media/") in kept_out


def test_health_data_never_goes_to_an_unencrypted_cloud_backup():
    """P14-09 (SEC-01): the data file holds health records, so Android's
    cloud backup runs only when it is encrypted with the screen lock."""
    rules = ET.parse(RES_XML / "data_extraction_rules.xml").getroot()
    assert rules.find("cloud-backup").get("disableIfNoEncryptionCapabilities") == "true"
    # Android 9-11: every include needs encryption or a phone-to-phone move.
    legacy = ET.parse(RES_XML_28 / "backup_rules.xml").getroot()
    includes = legacy.findall("include")
    assert includes, "with no include, Android 11- would back up everything with no flag"
    paths = {(e.get("domain"), e.get("path")) for e in includes}
    assert ("root", "app_webview/") in paths  # where the WebView keeps localStorage
    assert ("file", ".") in paths  # the file mirror and snapshots
    for e in includes:
        assert e.get("requireFlags") in ("clientSideEncryption", "deviceToDeviceTransfer"), e.attrib
    for path in paths:
        flags = {e.get("requireFlags") for e in includes if (e.get("domain"), e.get("path")) == path}
        assert flags == {"clientSideEncryption", "deviceToDeviceTransfer"}, path


def test_android_8_backs_up_nothing():
    """Pentest AND-07: Android 8.0/8.1 ignores requireFlags, so the default
    res/xml rules (used only there, below xml-v28) exclude every domain."""
    rules = ET.parse(RES_XML / "backup_rules.xml").getroot()
    assert rules.findall("include") == []
    excludes = {(e.get("domain"), e.get("path")) for e in rules.findall("exclude")}
    for domain in ("root", "file", "database", "sharedpref", "external"):
        assert (domain, ".") in excludes, domain


def test_crash_lines_stay_on_the_phone():
    """Pentest AND-06: CrashPlugin's SharedPreferences never go to a backup."""
    crash = ("sharedpref", "fitness-os-crash.xml")
    rules = ET.parse(RES_XML / "data_extraction_rules.xml").getroot()
    for section in ("cloud-backup", "device-transfer"):
        assert crash in [(e.get("domain"), e.get("path")) for e in rules.find(section).findall("exclude")], section
    legacy = ET.parse(RES_XML_28 / "backup_rules.xml").getroot()
    assert crash in [(e.get("domain"), e.get("path")) for e in legacy.findall("exclude")]


def test_backup_folder_grant_stays_on_the_phone():
    """BAK-1: the folder grant lives in native prefs, outside Android's backup,
    and the plugin asks for no storage permission."""
    grant = ("sharedpref", "fitness-os-backup-folder.xml")
    rules = ET.parse(RES_XML / "data_extraction_rules.xml").getroot()
    for section in ("cloud-backup", "device-transfer"):
        assert grant in [(e.get("domain"), e.get("path")) for e in rules.find(section).findall("exclude")], section
    legacy = ET.parse(RES_XML_28 / "backup_rules.xml").getroot()
    assert grant in [(e.get("domain"), e.get("path")) for e in legacy.findall("exclude")]
    plugin = (ANDROID / "java" / "com" / "usefgamal" / "fitnessos" / "backup" / "BackupFolderPlugin.java").read_text()
    assert 'PREFS = "fitness-os-backup-folder"' in plugin
    manifest = (ANDROID / "AndroidManifest.xml").read_text()
    for permission in ("MANAGE_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "REQUEST_INSTALL_PACKAGES"):
        assert permission not in manifest, permission


def test_launcher_activity_and_file_provider_are_narrow():
    """Pentest AND-05 (task hijacking on Android 8-10) and SEC-10."""
    assert 'android:taskAffinity=""' in MANIFEST
    paths = ET.parse(RES_XML / "file_paths.xml").getroot()
    external = [e.get("path") for e in paths.findall("external-path")]
    assert external == ["Documents/"]
    assert [e.get("path") for e in paths.findall("external-files-path")] == ["Pictures/"]


def test_camera_photos_open_the_camera_and_never_reach_a_backup():
    """Capacitor's file input needs the camera app visible and its Pictures
    folder shared; the photos there are private until DevicePlugin deletes them."""
    assert "android.media.action.IMAGE_CAPTURE" in MANIFEST
    rules = ET.parse(RES_XML / "data_extraction_rules.xml").getroot()
    for section in ("cloud-backup", "device-transfer"):
        assert ("external", "Pictures/") in [(e.get("domain"), e.get("path")) for e in rules.find(section).findall("exclude")], section
    # Android 9-11: nothing is copied unless included, and external isn't.
    legacy = ET.parse(RES_XML_28 / "backup_rules.xml").getroot()
    assert "external" not in {e.get("domain") for e in legacy.findall("include")}


def test_the_label_reader_sends_nothing():
    """ML Kit's usage sender is removed, on top of having no INTERNET."""
    assert "registerPlugin(LabelReaderPlugin.class);" in (ANDROID / "java" / "com" / "usefgamal" / "fitnessos" / "AppActivity.java").read_text(encoding="utf-8")
    service = MANIFEST.index("com.google.android.datatransport.runtime.backends.TransportBackendDiscovery")
    assert 'tools:node="remove"' in MANIFEST[service:service + 150]
    assert 'android.permission.INTERNET" tools:node="remove"' in MANIFEST


def test_the_health_privacy_text_mentions_android_backup():
    text = (ANDROID / "java" / "com" / "usefgamal" / "fitnessos" / "health" / "HealthPrivacyActivity.java").read_text(encoding="utf-8")
    assert "never sends your health data anywhere.\\n" not in text
    assert "screen lock" in text


def test_the_device_plugin_is_registered():
    main = (ANDROID / "java" / "com" / "usefgamal" / "fitnessos" / "AppActivity.java").read_text(encoding="utf-8")
    assert "registerPlugin(DevicePlugin.class);" in main


def test_the_photo_folder_in_the_rules_is_the_one_the_app_uses():
    photos = (ROOT / "mobile" / "src" / "store" / "photos.js").read_text(encoding="utf-8")
    assert "const DIR = 'progress-photos';" in photos
    media = (ROOT / "mobile" / "src" / "lib" / "exerciseMedia.js").read_text(encoding="utf-8")
    assert "MEDIA_DIR = 'exercise-media'" in media
    assert "Directory.Data" in photos  # Capacitor's Data directory is files/, the "file" domain


def test_debug_builds_install_beside_the_real_app():
    assert 'applicationId "com.usefgamal.fitnessos"' in GRADLE
    assert 'applicationIdSuffix ".debug"' in GRADLE
    debug_name = (ROOT / "mobile" / "android" / "app" / "src" / "debug" / "res" / "values" / "strings.xml").read_text(encoding="utf-8")
    assert "Fitness OS debug" in debug_name
    # Providers must follow the ID, or the two apps can't be installed together.
    assert "${applicationId}.fileprovider" in MANIFEST
    assert 'android:authorities="com.usefgamal' not in MANIFEST


def _version(tag):
    return subprocess.run(["bash", str(ROOT / "scripts" / "version-from-tag.sh"), tag], capture_output=True, text=True)


def test_release_versions_come_from_the_tag_and_only_go_up():
    out = _version("v0.4.1")
    assert out.returncode == 0
    assert out.stdout.split() == ["APK_VERSION_NAME=0.4.1", "APK_VERSION_CODE=4001"]
    codes = [int(_version(t).stdout.split("=")[-1]) for t in ("v0.4.1", "v0.4.2", "v0.5.0", "v0.10.0", "v1.0.0")]
    assert codes == sorted(codes) and len(set(codes)) == len(codes)
    assert codes[0] > 1000  # above every run-number build installed before tags


def test_bad_tags_are_refused():
    for tag in ("0.4.1", "v0.4", "v0.4.1-beta", "v0.0.9"):
        assert _version(tag).returncode != 0, tag


def test_only_tags_build_a_signed_release():
    wf = (ROOT / ".github" / "workflows" / "android.yml").read_text(encoding="utf-8")
    assert 'tags: ["v*"]' in wf
    assert "scripts/build-apk.sh unsigned" in wf
    assert "scripts/sign-apk.sh" in wf
    assert "if: ${{ startsWith(github.ref, 'refs/tags/v') }}" in wf  # the release job (P14-08)
    assert "check-apk.sh dist/fitness-os-release.apk com.usefgamal.fitnessos" in wf
    assert "check-apk.sh dist/fitness-os-debug.apk com.usefgamal.fitnessos.debug" in wf


def test_only_the_sign_step_sees_the_key():
    """PT-02 / SEC-05: npm, the tests, Vite and Gradle run with no signing
    secret; one step that runs only zipalign and apksigner holds it."""
    wf = (ROOT / ".github" / "workflows" / "android.yml").read_text(encoding="utf-8")
    steps = wf.split("      - ")
    with_secrets = [s for s in steps if "secrets.FITNESS_OS_" in s]
    assert len(with_secrets) == 1
    step = with_secrets[0]
    assert "scripts/sign-apk.sh" in step
    for tool in ("build-apk.sh", "npm ", "gradlew", "npx "):
        assert tool not in step, tool
    # PLAY-1: the Play bundle is signed in that same step, with JDK tools only.
    assert "scripts/sign-aab.sh" in step
    for script in ("sign-apk.sh", "sign-aab.sh"):
        sign_lines = (ROOT / "scripts" / script).read_text(encoding="utf-8").splitlines()
        sign = "\n".join(line for line in sign_lines if not line.lstrip().startswith("#"))
        for tool in ("npm", "gradlew", "node "):
            assert tool not in sign, (script, tool)
    build = (ROOT / "scripts" / "build-apk.sh").read_text(encoding="utf-8")
    assert "unset FITNESS_OS_KEYSTORE FITNESS_OS_KEYSTORE_PASSWORD" in build
