"""Mac development server only. Never bundled in the Tauri app."""
import ctypes as c

SERVICE = b"com.juriva.ai.backend"
ACCOUNT = b"openrouter-desktop"
SECURITY = "/System/Library/Frameworks/Security.framework/Security"


def _call(add=False, value=None):
    lib = c.CDLL(SECURITY)
    common = [None, len(SERVICE), SERVICE, len(ACCOUNT), ACCOUNT]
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
