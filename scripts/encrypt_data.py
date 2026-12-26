"""
Encrypt every exported map so only people with the password can read it.

  data/plain/<slug>.geojson   (local only, git-ignored, never published)
        -> public/data/<slug>.dat   (published; unreadable without the password)

The password is read from MAPS_PASSWORD in .env.local (git-ignored) or from the
environment. It is never written anywhere else.

File format (all binary):
  b"DMT1" | salt (16) | iv (12) | AES-256-GCM( gzip(json) ) with the 16-byte tag appended
Key = PBKDF2-HMAC-SHA256(password, salt, ITERATIONS). The browser decrypts it with
WebCrypto in src/lib/crypto.ts, which must use the same constants.

Usage:
  python -I scripts/encrypt_data.py            # encrypt all maps
  python -I scripts/encrypt_data.py khosos-bk  # only some
"""
from __future__ import annotations

import gzip
import os
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
PLAIN_DIR = ROOT / "data" / "plain"
PUBLIC_DIR = ROOT / "public" / "data"
MAGIC = b"DMT1"
ITERATIONS = 600_000
MIN_LENGTH = 8


def read_password() -> str:
    pw = os.environ.get("MAPS_PASSWORD", "")
    env = ROOT / ".env.local"
    if not pw and env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            key, sep, value = line.partition("=")
            if sep and key.strip() == "MAPS_PASSWORD":
                pw = value.strip().strip('"').strip("'")
    if not pw:
        sys.exit("MAPS_PASSWORD is not set. Write it in .env.local as: MAPS_PASSWORD=your-password")
    if len(pw) < MIN_LENGTH:
        sys.exit(f"MAPS_PASSWORD is too short: use at least {MIN_LENGTH} characters.")
    return pw


def encrypt(plaintext: bytes, password: str) -> bytes:
    salt, iv = os.urandom(16), os.urandom(12)
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITERATIONS)
    key = kdf.derive(password.encode("utf-8"))
    return MAGIC + salt + iv + AESGCM(key).encrypt(iv, gzip.compress(plaintext, 9, mtime=0), None)


def encrypt_slugs(slugs: list[str] | None = None) -> None:
    password = read_password()
    files = sorted(PLAIN_DIR.glob("*.geojson"))
    if slugs:
        files = [f for f in files if f.stem in slugs]
        missing = set(slugs) - {f.stem for f in files}
        if missing:
            sys.exit(f"No exported data for: {', '.join(sorted(missing))} (run export_layer.py first)")
    if not files:
        sys.exit(f"Nothing to encrypt in {PLAIN_DIR}")
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    for f in files:
        out = PUBLIC_DIR / f"{f.stem}.dat"
        out.write_bytes(encrypt(f.read_bytes(), password))
        print(f"ENCRYPTED {f.stem} -> {out.relative_to(ROOT)} ({out.stat().st_size / 1024:.0f} KB)")
    # Safety net: plain GeoJSON must never sit in the published folder.
    for stray in PUBLIC_DIR.glob("*.geojson"):
        stray.unlink()
        print(f"REMOVED unencrypted {stray.relative_to(ROOT)}")


if __name__ == "__main__":
    encrypt_slugs(sys.argv[1:] or None)
