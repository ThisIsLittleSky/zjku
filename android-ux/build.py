#!/usr/bin/env python3
"""Build the standalone offline Android WebView wrapper without Gradle."""
import argparse
import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def run(args):
    args = [str(arg) for arg in args]
    print("+", subprocess.list2cmdline(args))
    subprocess.run(args, check=True)


def sdk_root(override):
    candidates = [override, os.environ.get("ANDROID_SDK_ROOT"), os.environ.get("ANDROID_HOME")]
    adb = shutil.which("adb") or shutil.which("adb.exe")
    if adb:
        candidates.append(str(Path(adb).resolve().parent.parent))
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        candidates.append(str(Path(local_app_data) / "Android" / "Sdk"))
    for candidate in candidates:
        if candidate:
            root = Path(candidate).expanduser().resolve()
            if (root / "build-tools" / "35.0.1").is_dir() and \
                    (root / "platforms" / "android-35" / "android.jar").is_file():
                return root
    raise SystemExit("Android SDK 35.0.1 / android-35 not found; set ANDROID_SDK_ROOT or pass --sdk")


def jdk_tools(java_home):
    home = java_home or os.environ.get("JAVA_HOME")
    if home:
        bindir = Path(home).expanduser().resolve() / "bin"
        suffix = ".exe" if os.name == "nt" else ""
        tools = {name: bindir / (name + suffix) for name in ("java", "javac", "keytool")}
    else:
        tools = {}
        for name in ("java", "javac", "keytool"):
            found = shutil.which(name + (".exe" if os.name == "nt" else "")) or shutil.which(name)
            if not found:
                raise SystemExit(f"JDK tool '{name}' not found; set JAVA_HOME or add JDK 17 to PATH")
            tools[name] = Path(found).resolve()
    for name, path in tools.items():
        if not path.is_file():
            raise SystemExit(f"JDK tool not found: {path}")
    version = subprocess.run([str(tools["java"]), "-version"], capture_output=True, text=True)
    version_text = version.stdout + version.stderr
    match = re.search(r'version "(?:1\.)?(\d+)', version_text)
    if version.returncode or not match or int(match.group(1)) != 17:
        raise SystemExit(f"JDK 17 required; detected: {version_text.strip() or 'unknown version'}")
    return tools


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sdk", help="Android SDK root (defaults to SDK environment variables or discovery)")
    parser.add_argument("--java-home", help="JDK 17 root (defaults to JAVA_HOME or PATH discovery)")
    parser.add_argument("--out", default=str(ROOT / "dist" / "minghu-inventory.apk"),
                        help="APK output path")
    args = parser.parse_args()

    sdk = sdk_root(args.sdk)
    tools = jdk_tools(args.java_home)
    build_tools = sdk / "build-tools" / "35.0.1"
    android_jar = sdk / "platforms" / "android-35" / "android.jar"
    aapt2 = build_tools / ("aapt2.exe" if os.name == "nt" else "aapt2")
    zipalign = build_tools / ("zipalign.exe" if os.name == "nt" else "zipalign")
    d8_jar = build_tools / "lib" / "d8.jar"
    signer_jar = build_tools / "lib" / "apksigner.jar"
    for path in (aapt2, zipalign, d8_jar, signer_jar):
        if not path.is_file():
            raise SystemExit(f"Required Android build tool not found: {path}")

    entry = ROOT / "assets" / "index.html"
    if not entry.is_file():
        raise SystemExit(f"Missing required offline entry page: {entry}")
    out = Path(args.out).expanduser().resolve()
    if out == ROOT or any(source == out or source in out.parents
                          for source in (ROOT / "assets", ROOT / "src", ROOT / "res")):
        raise SystemExit("APK output must not replace a project source or asset")
    out.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="minghu-android-build-") as temp:
        work = Path(temp)
        project = work / "project"
        for folder in ("res", "src", "assets"):
            shutil.copytree(ROOT / folder, project / folder)
        shutil.copy2(ROOT / "AndroidManifest.xml", project / "AndroidManifest.xml")
        classes = work / "classes"
        dex = work / "dex"
        generated = work / "gen"
        classes.mkdir()
        dex.mkdir()
        generated.mkdir()
        base = work / "base.apk"
        raw = work / "raw.apk"
        aligned = work / "aligned.apk"
        staged = work / "signed.apk"
        compiled_resources = work / "resources.zip"

        run([aapt2, "compile", "--dir", project / "res", "-o", compiled_resources])
        run([aapt2, "link", "-o", base, "--manifest", project / "AndroidManifest.xml",
             "-I", android_jar, "-R", compiled_resources, "--auto-add-overlay",
             "--min-sdk-version", "23", "--target-sdk-version", "35",
             "--version-code", "1", "--version-name", "1.0", "--java", generated])

        sources = sorted((project / "src").rglob("*.java"))
        generated_sources = sorted(generated.rglob("*.java"))
        run([tools["javac"], "-source", "8", "-target", "8", "-bootclasspath", android_jar,
             "-d", classes, *sources, *generated_sources])
        class_files = sorted(classes.rglob("*.class"))
        run([tools["java"], "-cp", d8_jar, "com.android.tools.r8.D8", "--min-api", "23",
             "--lib", android_jar, "--output", dex, *class_files])

        with zipfile.ZipFile(base, "r") as source_zip, \
                zipfile.ZipFile(raw, "w", zipfile.ZIP_DEFLATED) as apk_zip:
            for item in source_zip.infolist():
                apk_zip.writestr(item, source_zip.read(item.filename))
            apk_zip.write(dex / "classes.dex", "classes.dex")
            for asset in sorted(path for path in (project / "assets").rglob("*") if path.is_file()):
                apk_zip.write(asset, "assets/" + asset.relative_to(project / "assets").as_posix())

        keystore = ROOT / ".debug.keystore"
        if not keystore.exists():
            run([tools["keytool"], "-genkeypair", "-keystore", keystore, "-storepass", "android",
                 "-alias", "androiddebugkey", "-keypass", "android", "-dname",
                 "CN=Android Debug,O=Android,C=US", "-keyalg", "RSA", "-keysize", "2048",
                 "-validity", "10000"])
        run([zipalign, "-f", "4", raw, aligned])
        signer = [tools["java"], "-jar", signer_jar]
        run([*signer, "sign", "--ks", keystore, "--ks-pass", "pass:android",
             "--key-pass", "pass:android", "--out", staged, aligned])
        run([*signer, "verify", "--verbose", staged])

        descriptor, adjacent_stage = tempfile.mkstemp(prefix=".minghu-inventory-", suffix=".apk",
                                                        dir=out.parent)
        os.close(descriptor)
        try:
            shutil.copyfile(staged, adjacent_stage)
            os.replace(adjacent_stage, out)
        finally:
            if os.path.exists(adjacent_stage):
                os.unlink(adjacent_stage)

    print(f"Built: {out}")


if __name__ == "__main__":
    main()
