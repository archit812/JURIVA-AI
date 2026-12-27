"""Keychain access for the private Mac owner service."""
import ctypes as c

SERVICE = b"com.juriva.ai.backend"
ACCOUNT = b"openrouter-desktop"
SECURITY = "/System/Library/Frameworks/Security.framework/Security"


def _call(add=False, value=None, account=ACCOUNT):
    lib = c.CDLL(SECURITY)
    common = [None, len(SERVICE), SERVICE, len(account), account]
    args = [c.c_void_p, c.c_uint32, c.c_char_p, c.c_uint32, c.c_char_p]
    if add:
        save = lib.SecKeychainAddGenericPassword
        save.argtypes = args + [c.c_uint32, c.c_char_p, c.c_void_p]
        status = save(*common, len(value), value, None)
        if status:
            raise RuntimeError("Keychain write failed (%d)" % status)
        return
    find = lib.SecKeychainFindGenericPassword
    find.argtypes = args + [c.POINTER(c.c_uint32), c.POINTER(c.c_void_p), c.c_void_p]
    size, ptr = c.c_uint32(), c.c_void_p()
    status = find(*common, c.byref(size), c.byref(ptr), None)
    if status == -25300:
        return ""
    if status:
        raise RuntimeError("Keychain unavailable (%d)" % status)
    try:
        return c.string_at(ptr, size.value).decode("ascii")
    finally:
        lib.SecKeychainItemFreeContent(None, ptr)


def load():
    return _call()


def provision(value):
    if not value.startswith("sk-or-") or not 32 <= len(value) <= 512 or not value.isascii() or any(ch.isspace() for ch in value):
        raise ValueError("Invalid credential")
    _call(True, value.encode("ascii"))


LIVE_ACCOUNT = b"openai-live"


def load_live():
    return _call(account=LIVE_ACCOUNT)


def provision_live(value):
    if (not value.startswith("sk-") or value.startswith("sk-or-") or not value.isascii()
            or not 32 <= len(value) <= 512 or not value.isprintable() or " " in value):
        raise ValueError("Use a dedicated OpenAI project key for Live.")
    _call(True, value.encode("ascii"), account=LIVE_ACCOUNT)


if __name__ == "__main__":
    import getpass
    import sys
    if sys.argv[1:] != ["--setup-live"] or not sys.stdin.isatty():
        raise SystemExit("Run owner_keychain.py --setup-live in a local terminal.")
    provision_live(getpass.getpass("OpenAI project key for Juriva Live (hidden): "))
    print("Stored in the login Keychain. Restart Juriva to enable GPT Live.")
