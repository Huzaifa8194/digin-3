"""Logging helpers."""
import logging


class NoTraceback(logging.Filter):
    """Keeps the one-line message but drops the traceback (e.g. for rejected Host
    headers, which scanners send all day)."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.exc_info = None
        record.exc_text = None
        return True
