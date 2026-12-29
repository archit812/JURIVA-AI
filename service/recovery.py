"""Copy an existing ledger into a fresh file. Restore offline, then reconcile."""

import argparse
import os
import sqlite3
from contextlib import closing
from pathlib import Path

from .ledger import log, require


def copy(source, target, restore=False):
    source, target = Path(source).resolve(strict=True), Path(target).absolute()
    require(
        source.is_file()
        and not any(
            Path(str(target) + s).exists() for s in ("-wal", "-shm", "-journal")
        )
    )
    os.close(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
    try:
        with (
            closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as src,
            closing(sqlite3.connect(target)) as db,
        ):
            src.backup(db)
            require(db.execute("PRAGMA integrity_check").fetchone()[0] == "ok")
            require(not db.execute("PRAGMA foreign_key_check").fetchall())
            for table in (
                "users",
                "plans",
                "access",
                "spending",
                "calls",
                "checkout",
                "events",
                "tickets",
                "audit",
            ):
                db.execute(f"SELECT 1 FROM {table} LIMIT 1")
            if restore:
                db.execute("DELETE FROM access")
                db.execute("DELETE FROM calls")
                db.execute("UPDATE users SET generation=generation+1")
                db.execute(
                    "UPDATE plans SET state='review' WHERE subscription IS NOT NULL"
                )
                db.execute("UPDATE checkout SET expiry=0")
                log(db, "system", "restore", "all")
                db.commit()
            db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    except Exception:
        target.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=["backup", "restore"])
    parser.add_argument("source")
    parser.add_argument("target")
    args = parser.parse_args()
    copy(args.source, args.target, args.operation == "restore")
