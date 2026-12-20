"""P14-08: install and release you can trust (TL-06, SEC-04/05/06/08)."""

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = ROOT / ".github" / "workflows"


def _text(name):
    return (WORKFLOWS / name).read_text(encoding="utf-8")


def _job(name, job):
    """The lines of one job (no YAML parser in the test deps)."""
    m = re.search(rf"^  {job}:\n(.*?)(?=^  \w[\w-]*:\n|\Z)", _text(name), re.S | re.M)
    assert m, job
    return m.group(1)


def test_every_action_is_pinned_to_a_commit():
    # The workflows and the shared setup steps in .github/actions/. A local
    # action (./.github/actions/...) is this repo's own code at the same
    # commit, so it needs no pin; the actions inside it do.
    local = ROOT / ".github" / "actions"
    files = [*WORKFLOWS.glob("*.yml"), *local.glob("*/action.yml")]
    assert len(files) > 3
    for f in files:
        for line in f.read_text(encoding="utf-8").splitlines():
            m = re.search(r"uses:\s*([^\s#]+)", line)
            if not m:
                continue
            ref = m.group(1)
            if ref.startswith("./.github/actions/"):
                assert (ROOT / ref / "action.yml").is_file(), f"{f.name}: {ref}"
                continue
            assert re.fullmatch(r"[\w.-]+/[\w.-]+(?:/[\w.-]+)*@[0-9a-f]{40}", ref), f"{f.name}: {ref}"


def test_the_default_token_can_only_read():
    for f in WORKFLOWS.glob("*.yml"):
        assert re.search(r"^permissions:\n  contents: read\n", _text(f.name), re.M), f.name


def test_only_the_release_job_can_write_and_it_needs_approval():
    release, apk = _job("android.yml", "release"), _job("android.yml", "apk")
    assert "    environment: release\n" in release
    assert "      contents: write" in release
    assert "startsWith(github.ref, 'refs/tags/v')" in release
    assert "permissions" not in apk
    assert "secrets." not in apk
    assert "    environment: release\n" in _job("make-signing-key.yml", "key")


def test_the_update_test_writes_only_to_see_drafts():
    # Releases are drafts, which GitHub hides from a read-only token. The
    # update test may write so it can list them, but it holds no secrets.
    update = _job("android.yml", "update-test")
    assert "      contents: write" in update
    assert "secrets." not in update


def test_releases_stay_drafts():
    # The repo is public: a published release would let anyone download the
    # APK, so the release job only ever creates or keeps a draft.
    release = _job("android.yml", "release")
    assert "gh release create" in release and "gh release edit" in release
    for line in release.splitlines():
        if "gh release create" in line:
            assert " --draft " in line, line
        if "gh release edit" in line:
            assert " --draft=true " in line, line
    drafts = _job("draft-releases.yml", "drafts")
    assert "if: github.actor == github.repository_owner" in drafts
    assert "secrets." not in drafts
    assert "-F draft=true" in drafts
    assert "isDraft | not" not in (ROOT / "scripts" / "update-over-install.sh").read_text(encoding="utf-8")


def test_the_keystore_artifact_is_encrypted():
    text = (WORKFLOWS / "make-signing-key.yml").read_text(encoding="utf-8")
    assert "openssl enc -aes-256-cbc -pbkdf2 -iter 600000" in text
    assert "path: ${{ runner.temp }}/enc/" in text


def test_release_notes_list_hashes_and_the_signing_code(tmp_path):
    apk = tmp_path / "tafra-0.6.0.apk"
    apk.write_bytes(b"apk")
    cert = ":".join(["AB", "CD", "EF", "01"] * 8)
    out = subprocess.run(
        [str(ROOT / "scripts" / "release-notes.sh"), "0.6.0", cert, str(apk)],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    assert "Signing code: `ABCD-EF01`" in out
    assert "tafra-0.6.0.apk | `" in out
    assert "dd37c2d7274f7ea982cb83390c36918fee9ce8889073c44b68cdc00bdb8c3e04" in out  # sha256 of b"apk"
    assert "don't uninstall" in out
    bad = subprocess.run([str(ROOT / "scripts" / "release-notes.sh"), "0.6.0", "nope", str(apk)], capture_output=True)
    assert bad.returncode != 0


def test_a_tag_must_match_the_app_version(tmp_path):
    """Audit REL-1: a tag that differs from mobile/package.json is refused."""
    script = str(ROOT / "scripts" / "check-whats-new.sh")
    pkg = tmp_path / "package.json"
    pkg.write_text('{\n  "name": "x",\n  "version": "1.0.1",\n}\n', encoding="utf-8")
    ok = subprocess.run([script, "1.0.1"], capture_output=True, text=True, env={"PACKAGE_JSON": str(pkg), "PATH": "/usr/bin:/bin"})
    assert ok.returncode == 0, ok.stderr
    pkg.write_text('{\n  "name": "x",\n  "version": "1.1.44",\n}\n', encoding="utf-8")
    bad = subprocess.run([script, "1.0.1"], capture_output=True, text=True, env={"PACKAGE_JSON": str(pkg), "PATH": "/usr/bin:/bin"})
    assert bad.returncode != 0
    assert "mobile/package.json says 1.1.44" in bad.stderr


def test_gradle_wrapper_download_is_checked():
    """PT-06: Gradle refuses a wrapper download whose SHA-256 doesn't match.
    The value is the "Complete (-all) ZIP" one on gradle.org/release-checksums
    for the version in distributionUrl; update both together."""
    props = (Path(__file__).resolve().parent.parent / "mobile/android/gradle/wrapper/gradle-wrapper.properties").read_text()
    assert re.search(r"^distributionSha256Sum=[0-9a-f]{64}$", props, re.M), "add distributionSha256Sum"
