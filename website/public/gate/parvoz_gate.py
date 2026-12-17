#!/usr/bin/env python3
"""Parvoz Gate — maktab kirishidagi USB NFC o'qigichlar agenti.

O'qigichlar USB klaviatura bo'lib ishlaydi ("keyboard wedge"): karta tegizilsa UID'ni juda tez
"yozadi" va odatda Enter bosadi. Agent har bir o'qigichni Linux evdev orqali alohida o'qiydi va
EVIOCGRAB bilan egallaydi (tegish brauzer yoki konsolga yozilmaydi, ikki o'qigich aralashmaydi),
har bir tegishni avval SQLite navbatiga yozadi, keyin qurilma kaliti bilan serverga yuboradi.

    parvoz-gate pair KOD [--server URL]   qurilmani maktabga ulash (kod — paneldan)
    parvoz-gate run                       xizmat (systemd: parvoz-gate.service)
    parvoz-gate status                    holat: aloqa, navbat, o'qigichlar

Faqat Python >= 3.9 standart kutubxonasi. Linux'ga xos chaqiriqlar (ioctl, /proc, /dev/input)
faqat funksiyalar ichida — modul macOS'da ham import qilinadi (testlar).
O'rnatish yo'riqnomasi: https://farzandimedu.uz/gate/
"""
from __future__ import annotations

import argparse
import errno
import fcntl
import http.client
import ipaddress
import json
import os
import re
import select
import shutil
import signal
import socket
import sqlite3
import struct
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from queue import Empty, Queue
from typing import Any, Callable, Dict, Iterable, List, Optional, Set, Tuple

VERSION = "1.0.0"
DEFAULT_SERVER = "https://farzandimedu.uz"
API_PREFIX = "/api/school/gate"
SERVICE_NAME = "parvoz-gate"
DEFAULT_CONFIG_PATH = "/etc/parvoz-gate/config.json"
DEFAULT_STATE_DIR = "/var/lib/parvoz-gate"
PROC_INPUT_DEVICES = "/proc/bus/input/devices"
DEV_INPUT_DIR = "/dev/input"
BOOT_ID_PATH = "/proc/sys/kernel/random/boot_id"
UPTIME_PATH = "/proc/uptime"
QUEUE_FILE, READERS_FILE, STATUS_FILE, LOCK_FILE = "queue.db", "readers.json", "status.json", "agent.lock"

EXIT_OK, EXIT_ERROR, EXIT_BAD_CODE = 0, 1, 2

# O'qish qoidalari — school-panel/src/features/cards/card-wedge.ts bilan bir xil.
WEDGE_MAX_GAP_SEC = 0.080  # belgilar orasidagi eng katta oraliq (o'qigich ~5–30 ms yozadi)
WEDGE_IDLE_SEC = 0.150  # Enter bo'lmasa — oxirgi belgidan shuncha keyin o'qish yakunlanadi
MIN_REPORTED_INVALID = 4  # bundan qisqa tushunilmagan "portlash" — odam yozgan, hisoblanmaydi
# Noma'lum qurilma shu vaqt ichida o'qigichda yo'q tugmani (harf, Ctrl, ...) bosgan bo'lsa — bu oddiy
# klaviatura: undan kelgan raqamlar (masalan tez terilgan parol) o'qigich deb o'rganilmaydi va yuborilmaydi.
KEYBOARD_EVIDENCE_SEC = 600.0

# Vaqtlar (soniya).
SELECT_TIMEOUT_SEC = 0.05
RESCAN_SEC = 3.0
STATUS_EVERY_SEC = 5.0
NTP_CACHE_SEC = 60.0
CONFIG_POLL_SEC = 5.0
HTTP_TIMEOUT_SEC = 10.0
DEFAULT_HEARTBEAT_SEC = 60
MIN_HEARTBEAT_SEC = 10
MAX_HEARTBEAT_SEC = 3600
HEARTBEAT_RETRY_SEC = 5.0
TOKEN_RETRY_SEC = 300.0
BACKOFF_MIN_SEC = 1.0
BACKOFF_MAX_SEC = 60.0
SENDER_IDLE_SEC = 30.0
OFFSET_WAIT_SEC = 5.0
STORE_RETRY_SEC = 1.0
SHUTDOWN_JOIN_SEC = 5.0
STALE_STATUS_SEC = 30.0

MAX_RESPONSE_BYTES = 256 * 1024
MAX_HEARTBEAT_READERS = 8
MAX_LABEL_CHARS = 40
MAX_HOSTNAME_CHARS = 64
MAX_VERSION_CHARS = 32
# Server heartbeat'da shundan kattasini rad etadi (400) — rad etilsa server vaqti ham olinmay qoladi.
MAX_REPORTED_UPTIME_SEC = 10 * 365 * 86400
MAX_REPORTED_QUEUE = 1_000_000
MAX_REPORTED_DROPPED = 1_000_000_000
DISPLAY_TZ = timezone(timedelta(hours=5))  # Toshkent vaqti (yozgi vaqt yo'q)

# evdev: struct input_event = timeval (2 x long) + type + code + value.
EV_SYN, EV_KEY = 0, 1
SYN_DROPPED = 3  # kernel buferi (klaviaturada 64 hodisa) to'lib, hodisalar tashlandi
KEY_PRESS = 1  # 0 — qo'yib yuborish, 2 — avtotakror
EVIOCGRAB = 0x40044590
EVENT_FORMAT = "llHHi"
EVENT_SIZE = struct.calcsize(EVENT_FORMAT)  # 64-bit: 24, 32-bit ARM: 16
READ_CHUNK = EVENT_SIZE * 64
USB_BUS = 0x0003

KEY_CHARS: Dict[int, str] = {
    2: "1", 3: "2", 4: "3", 5: "4", 6: "5", 7: "6", 8: "7", 9: "8", 10: "9", 11: "0",
    30: "A", 48: "B", 46: "C", 32: "D", 18: "E", 33: "F",
    79: "1", 80: "2", 81: "3", 75: "4", 76: "5", 77: "6", 71: "7", 72: "8", 73: "9", 82: "0",
    # MINUS, SEMICOLON, SPACE, KPMINUS — ajratgich. Brauzerdagi «Kirish nuqtasi» (card-wedge.ts) bilan
    # aynan bir xil: o'sha o'qigich ikkala yo'lda ham bir xil UID beradi — berilgan kartalar o'zgarmaydi.
    12: ":", 39: ":", 57: ":", 74: ":",
}
END_KEYS = frozenset({28, 96, 15})  # ENTER, KPENTER, TAB
IGNORED_KEYS = frozenset({42, 54, 58, 69})  # LEFTSHIFT, RIGHTSHIFT, CAPSLOCK, NUMLOCK
IGNORE, END, RESET = "ignore", "end", "reset"

READER_KEY_RE = re.compile(r"[A-Za-z0-9._:-]{1,32}")
TOKEN_INVALID_CODE = "GATE_TOKEN_INVALID"
SCHOOL_SUSPENDED_CODE = "SCHOOL_SUSPENDED"
CODE_INVALID_CODE = "GATE_CODE_INVALID"
_SERVER_WORD = re.compile(r"[A-Z][A-Z0-9_]{0,39}")
PAIR_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
UID_HEX_LENGTHS = frozenset({8, 14, 20})
DECIMAL_UID_BYTES = {10: 4, 15: 7, 16: 7, 17: 7}  # o'nlik UID uzunligi → bayt soni
_UID_SEPARATORS = re.compile(r"[\s:-]")
_HEX = re.compile(r"[0-9A-Fa-f]+")
_DIGITS = re.compile(r"[0-9]+")
_EVENT_NODE = re.compile(r"event[0-9]+")
_PHYS_USB = re.compile(r"usb-(?P<bus>.+)-(?P<port>[0-9]+(?:\.[0-9]+)*)(?:/input[0-9]+)?")
_ISO = re.compile(
    r"([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})"
    r"(?:\.([0-9]{1,9}))?(Z|[+-][0-9]{2}:[0-9]{2})"
)

# ----------------------------------------------------------------------------- umumiy yordamchilar

_log_lock = threading.Lock()


def log(message: str) -> None:
    """Bitta qator stdout'ga (journald vaqtni o'zi qo'shadi). Kalit va to'liq UID hech qachon yozilmaydi."""
    with _log_lock:
        sys.stdout.write(message + "\n")
        sys.stdout.flush()


def say_error(message: str) -> None:
    sys.stderr.write(message + "\n")
    sys.stderr.flush()


def iso_utc(epoch: float) -> str:
    """Epoch → '2026-12-17T03:12:45.123Z' (JS toISOString bilan bir xil)."""
    stamp = datetime.fromtimestamp(epoch, tz=timezone.utc)
    return stamp.strftime("%Y-%m-%dT%H:%M:%S") + ".%03dZ" % (stamp.microsecond // 1000)


def parse_iso(value: Any) -> Optional[float]:
    """ISO 8601 vaqt (server javobi) → epoch; tushunilmasa None."""
    match = _ISO.fullmatch(value.strip()) if isinstance(value, str) else None
    if match is None:
        return None
    try:
        epoch = datetime(*[int(part) for part in match.groups()[:6]], tzinfo=timezone.utc).timestamp()
    except ValueError:
        return None
    zone = match.group(8)
    if zone != "Z":
        sign = 1 if zone[0] == "+" else -1
        epoch -= sign * (int(zone[1:3]) * 3600 + int(zone[4:6]) * 60)
    return epoch + (float("0." + match.group(7)) if match.group(7) else 0.0)


def clock_text(epoch: Optional[float]) -> str:
    """Toshkent vaqti, masalan '17.12 08:12:45' (holat chiqishi uchun)."""
    if epoch is None:
        return "—"
    return datetime.fromtimestamp(epoch, DISPLAY_TZ).strftime("%d.%m %H:%M:%S")


def write_json_atomic(path: str, data: Any, mode: int = 0o644, durable: bool = False) -> None:
    """Vaqtinchalik fayl + os.replace: o'quvchi hech qachon yarim yozilgan faylni ko'rmaydi."""
    tmp = "%s.tmp-%d-%d" % (path, os.getpid(), threading.get_ident())
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            os.fchmod(handle.fileno(), mode)
            json.dump(data, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            if durable:
                handle.flush()
                os.fsync(handle.fileno())
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def config_path() -> str:
    return os.environ.get("PARVOZ_GATE_CONFIG") or DEFAULT_CONFIG_PATH


def state_dir_path() -> str:
    return os.environ.get("PARVOZ_GATE_STATE_DIR") or DEFAULT_STATE_DIR


def last4(uid: str) -> str:
    """Loglar uchun: UID'ning faqat oxirgi 4 belgisi."""
    return "..." + uid[-4:]


def device_hostname() -> str:
    return socket.gethostname()[:MAX_HOSTNAME_CHARS]


def agent_version() -> str:
    return VERSION[:MAX_VERSION_CHARS]


# ----------------------------------------------------------------------------- UID va kodlar


def normalize_reader_uid(raw: str) -> Optional[str]:
    """O'qigich yozgan matn → katta harfli hex UID (school-panel normalizeReaderUid bilan bir xil).

    Ajratgichlarsiz hex (8, 14 yoki 20 belgi) — o'zi; 10 xonali o'nlik — 4 bayt, 15–17 xonali — 7 bayt.
    """
    compact = _UID_SEPARATORS.sub("", raw)
    if _HEX.fullmatch(compact) and len(compact) in UID_HEX_LENGTHS:
        return compact.upper()
    digits = raw.strip()
    size = DECIMAL_UID_BYTES.get(len(digits)) if _DIGITS.fullmatch(digits) else None
    if size is None:
        return None
    value = int(digits)
    if value >= 1 << (8 * size):
        return None
    return format(value, "0%dX" % (2 * size))


def normalize_pair_code(raw: str) -> Optional[str]:
    """'abcd efgh' / 'ABCD-EFGH' → 'ABCD-EFGH'; alifbodan tashqari belgi bo'lsa None."""
    compact = re.sub(r"[\s-]", "", raw).upper()
    if len(compact) != 8 or any(char not in PAIR_CODE_ALPHABET for char in compact):
        return None
    return compact[:4] + "-" + compact[4:]


def normalize_server(url: str) -> Optional[str]:
    """Faqat https (kalit tarmoqda ochiq yurmasin); http — faqat shu kompyuterning o'zi (sinov uchun)."""
    parsed = urllib.parse.urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    if parsed.scheme == "http" and not _is_loopback(parsed.hostname or ""):
        return None
    return url.strip().rstrip("/")


def _is_loopback(host: str) -> bool:
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


# ----------------------------------------------------------------------------- klaviatura oqimi


def key_token(code: int) -> str:
    """evdev tugma kodi → belgi yoki IGNORE / END / RESET."""
    if code in IGNORED_KEYS:
        return IGNORE
    if code in END_KEYS:
        return END
    return KEY_CHARS.get(code, RESET)


class BurstParser:
    """Bitta qurilmaning tugmalaridan o'qigich "portlashi"ni ajratadi (vaqtlar tashqaridan beriladi).

    Belgilar orasi hodisa vaqti (tv_sec + tv_usec) bilan, Enter'siz yakun esa time.monotonic() bilan o'lchanadi.
    """

    def __init__(self) -> None:
        self.buffer = ""
        self.last_at = float("-inf")  # oxirgi belgining hodisa vaqti
        self.last_mono = float("-inf")  # oxirgi belgi qayta ishlangan payt (monotonic)
        self.other_key_mono = float("-inf")  # o'qigichda yo'q tugma oxirgi marta bosilgan payt
        self.broken = False  # SYN_DROPPED: joriy o'qish oxirigacha (Enter yoki jimlik) tashlanadi

    def overflow(self, mono: float) -> None:
        """Hodisalar yo'qoldi: UID'ning qolgan qismi (masalan 8 belgisi) karta deb yuborilmasin."""
        self.buffer, self.broken, self.last_mono = "", True, mono

    def key(self, code: int, at: float, mono: float) -> Optional[str]:
        """Tugma bosildi. Enter/Tab o'qishni yakunlasa — xom matnni qaytaradi."""
        token = key_token(code)
        if token == IGNORE:
            return None
        if token == RESET:
            self.buffer = ""
            self.other_key_mono = mono
            return None
        fast = at - self.last_at <= WEDGE_MAX_GAP_SEC
        if token == END:
            if self.broken:
                self.buffer, self.broken = "", False
                return None
            return self._take() if fast else None
        if not fast:
            self.buffer = ""
        if not self.broken:
            self.buffer += token
        self.last_at, self.last_mono = at, mono
        return None

    def waiting(self, mono: float) -> bool:
        return (bool(self.buffer) or self.broken) and mono - self.last_mono >= WEDGE_IDLE_SEC

    def idle(self, mono: float) -> Optional[str]:
        """Enter'siz o'qigich: oxirgi belgidan WEDGE_IDLE_SEC o'tgach o'qish yakunlanadi."""
        if not self.waiting(mono):
            return None
        if self.broken:
            self.buffer, self.broken = "", False
            return None
        return self._take()

    def _take(self) -> Optional[str]:
        raw, self.buffer = self.buffer, ""
        return raw or None


# ----------------------------------------------------------------------------- qurilmalar ro'yxati


@dataclass(frozen=True)
class InputDevice:
    """/proc/bus/input/devices dagi bitta blok."""

    bus: str
    vendor: str
    product: str
    name: str
    phys: str
    handlers: Tuple[str, ...]

    @property
    def event(self) -> Optional[str]:
        return next((h for h in self.handlers if _EVENT_NODE.fullmatch(h)), None)

    @property
    def is_candidate(self) -> bool:
        """USB + klaviatura (kbd) + eventN — o'qigich bo'lishi mumkin."""
        return _hex_int(self.bus) == USB_BUS and "kbd" in self.handlers and self.event is not None

    @property
    def key(self) -> str:
        return reader_key(self.phys, self.vendor, self.product)


def _hex_int(text: str) -> int:
    try:
        return int(text, 16)
    except ValueError:
        return -1


def parse_input_devices(text: str) -> List[InputDevice]:
    """/proc/bus/input/devices matni → qurilmalar (sof funksiya)."""
    devices = []
    for block in re.split(r"\n[ \t]*\n", text):
        fields = _block_fields(block)
        if "I" in fields and "H" in fields:
            devices.append(_device_from_fields(fields))
    return devices


def _block_fields(block: str) -> Dict[str, str]:
    fields: Dict[str, str] = {}
    for line in block.splitlines():
        if len(line) >= 3 and line[1:3] == ": " and line[0] not in fields:
            fields[line[0]] = line[3:].strip()
    return fields


def _device_from_fields(fields: Dict[str, str]) -> InputDevice:
    ident = dict(part.split("=", 1) for part in fields["I"].split() if "=" in part)
    return InputDevice(
        bus=ident.get("Bus", ""),
        vendor=ident.get("Vendor", ""),
        product=ident.get("Product", ""),
        name=_value_of(fields.get("N", ""), "Name").strip('"'),
        phys=_value_of(fields.get("P", ""), "Phys"),
        handlers=tuple(_value_of(fields["H"], "Handlers").split()),
    )


def _value_of(line: str, name: str) -> str:
    prefix = name + "="
    return line[len(prefix):].strip() if line.startswith(prefix) else ""


def reader_key(phys: str, vendor: str, product: str) -> str:
    """USB kontroller va port bo'yicha barqaror kalit: 'usb-0000:01:00.0-1.2/input0' → 'usb-0000:01:00.0-1.2'.

    Kontroller nomi ham kiradi: Raspberry Pi 5 va ba'zi kompyuterlarda ikki kontrollerning har birida '1'
    porti bor. Juda uzun bo'lsa — faqat port ('usb-1.2'); port yo'li topilmasa — 'usb-<vendor>-<product>'.
    """
    match = _PHYS_USB.fullmatch(phys.strip())
    if match:
        for key in ("usb-%s-%s" % (match.group("bus"), match.group("port")), "usb-" + match.group("port")):
            if READER_KEY_RE.fullmatch(key):
                return key
    fallback = "usb-%s-%s" % (_safe_id(vendor), _safe_id(product))
    return fallback if READER_KEY_RE.fullmatch(fallback) else "usb-unknown"


def _safe_id(text: str) -> str:
    return re.sub(r"[^0-9A-Za-z]", "", text)[:8].lower() or "0000"


def read_input_devices() -> str:
    with open(PROC_INPUT_DEVICES, encoding="utf-8", errors="replace") as handle:
        return handle.read()


def open_event_device(path: str) -> int:
    return os.open(path, os.O_RDONLY | os.O_NONBLOCK)


def grab_device(fd: int) -> None:
    """EVIOCGRAB: qurilma hodisalari faqat bizga keladi (fd yopilganda qo'yib yuboriladi)."""
    fcntl.ioctl(fd, EVIOCGRAB, 1)


# ----------------------------------------------------------------------------- o'qigichlar ro'yxati


def _same_hardware(info: Dict[str, str], device: InputDevice) -> bool:
    return info.get("vendor") == device.vendor.lower() and info.get("product") == device.product.lower()


class ReaderRegistry:
    """O'qigich deb tanilgan qurilmalar: <state>/readers.json.

    Kalit — USB kontroller va port yo'li (reader_key, serverga shu yuboriladi). Qurilma o'qigich deb faqat
    port VA VID:PID mos kelsa tanoladi: o'qigich turgan portga ulangan klaviatura egallanmaydi.
    Qurilma nomiga qaralmaydi (arzon o'qigichlarning nomi bir xil yoki umuman yo'q).
    """

    def __init__(self, path: str) -> None:
        self.path = path
        self._lock = threading.Lock()
        self._readers = self._load()

    def _load(self) -> Dict[str, Dict[str, str]]:
        try:
            with open(self.path, encoding="utf-8") as handle:
                data = json.load(handle)
        except FileNotFoundError:
            return {}
        except (OSError, ValueError) as exc:
            log(f"{self.path} o'qilmadi ({exc}) — o'qigichlar qaytadan o'rganiladi")
            return {}
        if not isinstance(data, dict):
            return {}
        return {
            key: dict(info)
            for key, info in data.items()
            if READER_KEY_RE.fullmatch(key) and isinstance(info, dict) and isinstance(info.get("label"), str)
        }

    def is_reader(self, device: InputDevice) -> bool:
        with self._lock:
            info = self._readers.get(device.key)
        return info is not None and _same_hardware(info, device)

    def label(self, key: str) -> str:
        with self._lock:
            info = self._readers.get(key)
        return info["label"] if info else key

    def items(self) -> List[Tuple[str, Dict[str, str]]]:
        """O'rganilgan tartibda (key, info) juftlari."""
        with self._lock:
            return [(key, dict(info)) for key, info in self._readers.items()]

    def learn(self, device: InputDevice) -> str:
        """O'qigichni saqlaydi; yorliq — o'rganish tartibida '1-o'qigich', '2-o'qigich', ...

        Shu portdagi boshqa o'qigich almashtirilgan bo'lsa — yorliq saqlanadi, VID:PID yangilanadi.
        fsync yo'q: bu o'qish thread'ida — ikkinchi o'qigichning UID'i shu payt kelayotgan bo'lishi mumkin
        (kernel buferi atigi 64 hodisa). Tok darhol o'chsa, eng yomoni — o'qigich yana bir tegishda o'rganiladi.
        """
        with self._lock:
            old = self._readers.get(device.key)
            if old is not None and _same_hardware(old, device):
                return old["label"]
            label = old["label"] if old else self._next_label()
            entry = {
                "label": label,
                "vendor": device.vendor.lower(),
                "product": device.product.lower(),
                "phys": device.phys,
                "name": device.name[:80],
                "learnedAt": iso_utc(time.time()),
            }
            updated = {**self._readers, device.key: entry}
            try:
                write_json_atomic(self.path, updated)
            except OSError as exc:
                log(f"{self.path} yozilmadi ({exc}) — o'qigich faqat shu ish davomida eslab qolinadi")
            self._readers = updated
            return label

    def _next_label(self) -> str:
        used = {info["label"] for info in self._readers.values()}
        number = len(self._readers) + 1
        while "%d-o'qigich" % number in used:
            number += 1
        return "%d-o'qigich" % number


# ----------------------------------------------------------------------------- evdev o'qish


@dataclass
class OpenDevice:
    info: InputDevice
    fd: int
    parser: BurstParser = field(default_factory=BurstParser)
    grabbed: bool = False
    notes: Set[str] = field(default_factory=set)  # shu qurilma haqida logga bir marta yozilganlar
    rest: bytes = b""


def vid_pid(device: InputDevice) -> str:
    return f"{device.vendor}:{device.product}".lower()


class Capture:
    """USB klaviatura-qurilmalarni evdev orqali o'qiydi; har bir qurilmaning o'z BurstParser'i bor.

    Qurilma nomiga qaralmaydi. Noma'lum qurilma (oddiy klaviatura bo'lishi mumkin) egallanmaydi va undan
    hech narsa yuborilmaydi: u o'qigich deb faqat tez yozilgan to'g'ri UID + Enter'dan keyin tanlanadi,
    port va VID:PID bilan saqlanadi va egallanadi. Saqlangan o'qigich (qayta yoqilgandan keyin ham)
    ochilishi bilanoq egallanadi.
    """

    def __init__(
        self,
        registry: ReaderRegistry,
        on_tap: Callable[[str, str, float], None],
        on_invalid: Callable[[str, int], None],
        *,
        list_devices: Callable[[], str] = read_input_devices,
        opener: Callable[[str], int] = open_event_device,
        grabber: Callable[[int], None] = grab_device,
        monotonic: Callable[[], float] = time.monotonic,
        idle_wait: Callable[[float], Any] = time.sleep,
    ) -> None:
        self.registry = registry
        self._on_tap = on_tap
        self._on_invalid = on_invalid
        self._list_devices = list_devices
        self._open = opener
        self._grab = grabber
        self._now = monotonic
        self._idle_wait = idle_wait
        self._devices: Dict[str, OpenDevice] = {}  # "event3" → qurilma
        self._open_errors: Dict[str, str] = {}  # bir xil xato logda takrorlanmasin
        self._scan_error: Optional[str] = None

    def connected_keys(self) -> Set[str]:
        """Ulangan va o'qigich deb tanilgan qurilmalar (oddiy klaviatura kirmaydi)."""
        return {device.info.key for device in self._devices.values() if self.registry.is_reader(device.info)}

    def rescan(self) -> None:
        """Yangi qurilmalarni ochadi, yo'qolgan yoki almashganlarini yopadi."""
        try:
            text = self._list_devices()
        except OSError as exc:
            message = f"{PROC_INPUT_DEVICES} o'qilmadi: {exc.strerror or exc}"
            if message != self._scan_error:
                log(message)
                self._scan_error = message
            return
        self._scan_error = None
        found = {device.event: device for device in parse_input_devices(text) if device.is_candidate}
        for event in list(self._devices):
            if found.get(event) != self._devices[event].info:
                self._close(event, "uzildi")
        for event, info in found.items():
            if event is not None and event not in self._devices:
                self._open_device(event, info)

    def _open_device(self, event: str, info: InputDevice) -> None:
        path = os.path.join(DEV_INPUT_DIR, event)
        try:
            fd = self._open(path)
        except OSError as exc:
            message = f"{path} ochilmadi: {exc.strerror or exc}"
            if self._open_errors.get(event) != message:
                log(message)
                self._open_errors[event] = message
            return
        self._open_errors.pop(event, None)
        device = OpenDevice(info, fd)
        self._devices[event] = device
        if self.registry.is_reader(info):
            log(f"{self.registry.label(info.key)} ulandi ({info.key}, {event})")
            self._try_grab(device)
        else:
            log(f"USB qurilma topildi: {info.name or event} ({info.key}, {vid_pid(info)}) — "
                "karta tegizilsa o'qigich deb tanlanadi")

    def poll(self, timeout: float) -> None:
        """Bitta aylanish: tayyor qurilmalarni o'qiydi va Enter'siz o'qishlarni yakunlaydi."""
        if not self._devices:
            self._idle_wait(timeout)
            return
        by_fd = {device.fd: event for event, device in self._devices.items()}
        try:
            ready, _, _ = select.select(list(by_fd), [], [], timeout)
        except (OSError, ValueError) as exc:
            log(f"select xatosi: {exc} — qurilmalar qayta ochiladi")
            self.close_all()  # keyingi rescan hammasini qaytadan ochadi
            return
        for fd in ready:
            if by_fd[fd] in self._devices:
                self._drain(by_fd[fd])
        self._finish_idle()

    def _drain(self, event: str) -> None:
        device = self._devices[event]
        while event in self._devices:
            try:
                chunk = os.read(device.fd, READ_CHUNK)
            except BlockingIOError:
                return
            except OSError as exc:
                # USB o'qigich sug'urib olinganda Linux read() ENODEV beradi — bu xato emas, oddiy uzilish.
                self._close(event, "uzildi" if exc.errno == errno.ENODEV else f"o'qishda xato ({exc.strerror or exc})")
                return
            if not chunk:
                self._close(event, "uzildi")
                return
            self._feed(device, chunk)

    def _feed(self, device: OpenDevice, chunk: bytes) -> None:
        data = device.rest + chunk
        usable = len(data) - len(data) % EVENT_SIZE
        device.rest = data[usable:]
        for sec, usec, etype, code, value in struct.iter_unpack(EVENT_FORMAT, data[:usable]):
            if etype == EV_SYN and code == SYN_DROPPED:
                device.parser.overflow(self._now())
                log(f"{self.registry.label(device.info.key)}: tugma hodisalari yo'qoldi (SYN_DROPPED) — "
                    "shu o'qish tashlandi, kartani qayta tegizish kerak")
            elif etype == EV_KEY and value == KEY_PRESS:
                raw = device.parser.key(code, sec + usec / 1_000_000, self._now())
                if raw is not None:
                    self._finish(device, raw, ended=True)

    def _finish_idle(self) -> None:
        for event in list(self._devices):
            device = self._devices.get(event)
            if device is None or not device.parser.waiting(self._now()):
                continue
            self._drain(event)  # navbatda hodisa qolgan bo'lsa — o'qish yarmida yakunlanmasin
            raw = device.parser.idle(self._now())
            if raw is not None:
                self._finish(device, raw, ended=False)

    def _finish(self, device: OpenDevice, raw: str, ended: bool) -> None:
        """Bitta o'qish yakunlandi (ended — Enter/Tab bilan, aks holda kutish vaqti o'tib)."""
        key = device.info.key
        is_reader = self.registry.is_reader(device.info)
        if not is_reader and self._now() - device.parser.other_key_mono < KEYBOARD_EVIDENCE_SEC:
            # oddiy klaviatura: matni saqlanmaydi, yuborilmaydi, logga yozilmaydi
            self._note(device, "oddiy klaviatura (boshqa tugmalar ham bosilgan) — o'qigich deb tanlanmadi")
            return
        uid = normalize_reader_uid(raw)
        if uid is None:
            if len(raw) >= MIN_REPORTED_INVALID:
                self._on_invalid(key, len(raw))
            return
        if not is_reader:
            if not ended:
                self._note(device, "Enter'siz yozildi — o'qigich deb faqat UID + Enter bilan tanlanadi")
                return
            self._learn(device)
        self._on_tap(key, uid, self._now())

    def _note(self, device: OpenDevice, message: str) -> None:
        if message not in device.notes:
            device.notes.add(message)
            log(f"{device.info.key}: {message}")

    def _learn(self, device: OpenDevice) -> None:
        info = device.info
        label = self.registry.learn(info)
        log(f"Yangi o'qigich: {label} ({info.key}, {vid_pid(info)}, {info.name or 'nomsiz'})")
        for other in self._devices.values():
            if self.registry.is_reader(other.info):
                self._try_grab(other)

    def _try_grab(self, device: OpenDevice) -> None:
        if device.grabbed:
            return
        try:
            self._grab(device.fd)
        except OSError as exc:
            log(f"{device.info.key}: o'qigichni egallab bo'lmadi ({exc.strerror or exc}) — boshqa dastur ushlab turibdimi?")
            return
        device.grabbed = True

    def _close(self, event: str, reason: Optional[str]) -> None:
        device = self._devices.pop(event, None)
        if device is None:
            return
        try:
            os.close(device.fd)  # yopilganda EVIOCGRAB ham qo'yib yuboriladi
        except OSError:
            pass
        if reason and self.registry.is_reader(device.info):
            log(f"{self.registry.label(device.info.key)} ({device.info.key}): {reason}")

    def close_all(self) -> None:
        for event in list(self._devices):
            self._close(event, None)


# ----------------------------------------------------------------------------- navbat (SQLite)


@dataclass(frozen=True)
class Tap:
    """Bitta tegish: o'qigich, UID va vaqt (mono — shu yuklanishdagi monotonic soat)."""

    reader: str
    uid: str
    boot_id: str
    mono: float
    wall: float
    wall_synced: bool


@dataclass(frozen=True)
class QueuedTap:
    id: int
    tap: Tap


QUEUE_SCHEMA = """
CREATE TABLE IF NOT EXISTS taps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reader TEXT NOT NULL,
    uid TEXT NOT NULL,
    boot_id TEXT NOT NULL,
    mono REAL NOT NULL,
    wall REAL NOT NULL,
    wall_synced INTEGER NOT NULL,
    created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
"""


class TapQueue:
    """Yo'qolmas FIFO navbat: <state>/queue.db (WAL, synchronous=FULL). Thread-xavfsiz."""

    def __init__(self, path: str) -> None:
        self.path = path
        self._lock = threading.Lock()
        self._db = sqlite3.connect(path, timeout=10, isolation_level=None, check_same_thread=False)
        try:
            self._db.execute("PRAGMA journal_mode=WAL")
            self._db.execute("PRAGMA synchronous=FULL")
            self._db.executescript(QUEUE_SCHEMA)
        except sqlite3.Error:
            self._db.close()
            raise

    def add(self, tap: Tap) -> int:
        with self._lock:
            cursor = self._db.execute(
                "INSERT INTO taps (reader, uid, boot_id, mono, wall, wall_synced, created) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (tap.reader, tap.uid, tap.boot_id, tap.mono, tap.wall, int(tap.wall_synced), iso_utc(time.time())),
            )
            return int(cursor.lastrowid)

    def head(self) -> Optional[QueuedTap]:
        """Eng eski tegish (qat'iy FIFO)."""
        with self._lock:
            row = self._db.execute(
                "SELECT id, reader, uid, boot_id, mono, wall, wall_synced FROM taps ORDER BY id LIMIT 1"
            ).fetchone()
        if row is None:
            return None
        return QueuedTap(int(row[0]), Tap(row[1], row[2], row[3], float(row[4]), float(row[5]), bool(row[6])))

    def delete(self, tap_id: int) -> None:
        with self._lock:
            self._db.execute("DELETE FROM taps WHERE id = ?", (tap_id,))

    def drop(self, tap_id: int) -> None:
        """Yuborib bo'lmaydigan tegishni o'chiradi va 'dropped' hisoblagichini oshiradi (bitta tranzaksiya)."""
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                self._db.execute("DELETE FROM taps WHERE id = ?", (tap_id,))
                self._db.execute("INSERT OR IGNORE INTO counters (name, value) VALUES ('dropped', 0)")
                self._db.execute("UPDATE counters SET value = value + 1 WHERE name = 'dropped'")
                self._db.execute("COMMIT")
            except sqlite3.Error:
                self._db.execute("ROLLBACK")
                raise

    def size(self) -> int:
        with self._lock:
            return int(self._db.execute("SELECT COUNT(*) FROM taps").fetchone()[0])

    def dropped(self) -> int:
        with self._lock:
            row = self._db.execute("SELECT value FROM counters WHERE name = 'dropped'").fetchone()
        return int(row[0]) if row else 0

    def close(self) -> None:
        with self._lock:
            self._db.close()


def open_queue(path: str) -> TapQueue:
    """Navbatni ochadi; fayl buzilgan bo'lsa (SD karta) — chetga olib, yangisini yaratadi."""
    try:
        return TapQueue(path)
    except sqlite3.OperationalError:
        raise  # band yoki ruxsat yo'q — bazaga tegmaymiz
    except sqlite3.DatabaseError as exc:
        aside = "%s.broken-%d" % (path, int(time.time()))
        log(f"Navbat bazasi buzilgan ({exc}) — {aside} ga ko'chirildi, yangisi yaratiladi")
        for suffix in ("", "-wal", "-shm"):
            if os.path.exists(path + suffix):
                os.replace(path + suffix, aside + suffix)
        return TapQueue(path)


# ----------------------------------------------------------------------------- vaqt

SEND, WAIT, DROP = "send", "wait", "drop"


def decide_tapped_at(tap: Tap, boot_id: str, offset: Optional[float]) -> Tuple[str, Optional[float]]:
    """Tegish vaqtini aniqlaydi → (SEND, epoch) | (WAIT, None) | (DROP, None).

    Raspberry Pi'da soat batareyasi yo'q: tok o'chib qayta yoqilsa, internet bo'lmasa soat noto'g'ri.
    """
    same_boot = tap.boot_id == boot_id
    if same_boot and offset is not None:
        return SEND, tap.mono + offset  # server soati bo'yicha
    if tap.wall_synced:
        return SEND, tap.wall  # tizim soati NTP bilan sinxron edi
    if same_boot:
        return WAIT, None  # birinchi muvaffaqiyatli heartbeat'ni kutamiz
    return DROP, None  # eski yuklanish, soatga ishonib bo'lmaydi


def read_boot_id() -> str:
    """Joriy yuklanish identifikatori (Linux); boshqa tizimda — taxminiy yuklanish vaqti."""
    try:
        with open(BOOT_ID_PATH, encoding="ascii") as handle:
            return handle.read().strip()
    except OSError:
        return "boot-%d" % int(time.time() - time.monotonic())


def ntp_synchronized() -> bool:
    """`timedatectl show -p NTPSynchronized --value` == 'yes'; har qanday xato — False."""
    try:
        result = subprocess.run(
            ["timedatectl", "show", "-p", "NTPSynchronized", "--value"],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            universal_newlines=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return result.returncode == 0 and result.stdout.strip() == "yes"


def system_uptime() -> int:
    try:
        with open(UPTIME_PATH, encoding="ascii") as handle:
            return int(float(handle.read().split()[0]))
    except (OSError, ValueError, IndexError):
        return int(time.monotonic())


class Clock:
    """boot_id, server soati bilan farq (har bir muvaffaqiyatli heartbeat'dan) va NTP holati."""

    def __init__(self, boot_id: str, ntp_check: Callable[[], bool] = ntp_synchronized) -> None:
        self.boot_id = boot_id
        self._ntp_check = ntp_check
        self._lock = threading.Lock()
        self._offset: Optional[float] = None
        self._synced = False

    def offset(self) -> Optional[float]:
        with self._lock:
            return self._offset

    def learn_offset(self, server_epoch: float, mono_start: float, mono_end: float) -> None:
        """offset = server vaqti − so'rov boshi va oxirining o'rtasi (monotonic)."""
        with self._lock:
            self._offset = server_epoch - (mono_start + mono_end) / 2.0

    def wall_synced(self) -> bool:
        with self._lock:
            return self._synced

    def refresh_ntp(self) -> None:
        synced = self._ntp_check()
        with self._lock:
            self._synced = synced


# ----------------------------------------------------------------------------- server API


class ApiError(Exception):
    """Server bilan aloqa bo'lmadi (tarmoq, DNS, TLS, kutish vaqti)."""


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """API hech qachon yo'naltirmaydi: 3xx — xato (keyinroq qayta urinish), kalit begona manzilga ketmaydi."""

    def redirect_request(self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str) -> None:
        return None


_API_OPENER = urllib.request.build_opener(_NoRedirect())


class GateApi:
    """Parvoz backend'iga JSON POST (urllib, 10 s). Kalit faqat sarlavhada, logga chiqmaydi."""

    def __init__(self, server: str, token: Optional[str] = None, timeout: float = HTTP_TIMEOUT_SEC) -> None:
        self.server = server.rstrip("/")
        self._token = token
        self._timeout = timeout

    def post(self, path: str, body: Dict[str, Any]) -> Tuple[int, Dict[str, Any]]:
        """POST /api/school/gate<path> → (HTTP status, JSON obyekt). Tarmoq xatosida ApiError."""
        request = urllib.request.Request(
            self.server + API_PREFIX + path,
            data=json.dumps(body).encode("utf-8"),
            method="POST",
            headers=self._headers(),
        )
        try:
            with _API_OPENER.open(request, timeout=self._timeout) as response:
                return response.status, _json_object(response.read(MAX_RESPONSE_BYTES))
        except urllib.error.HTTPError as exc:
            return exc.code, _json_object(_read_error_body(exc))
        except (urllib.error.URLError, http.client.HTTPException, OSError, ValueError) as exc:
            raise ApiError(_describe_network_error(exc)) from None

    def _headers(self) -> Dict[str, str]:
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "parvoz-gate/" + VERSION,
        }
        if self._token:
            headers["Authorization"] = "Bearer " + self._token
        return headers


def _json_object(raw: bytes) -> Dict[str, Any]:
    try:
        data = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _read_error_body(exc: urllib.error.HTTPError) -> bytes:
    try:
        return exc.read(MAX_RESPONSE_BYTES)
    except (OSError, http.client.HTTPException):
        return b""
    finally:
        exc.close()


def _describe_network_error(exc: BaseException) -> str:
    reason = getattr(exc, "reason", None) or exc
    if isinstance(reason, socket.timeout):
        return "javob kutish vaqti tugadi"
    return str(reason) or reason.__class__.__name__


def server_word(value: Any) -> str:
    """Server javobidagi kod/natija ('IN', 'GATE_TOKEN_INVALID') — faqat shunday so'z logga yoziladi."""
    return value if isinstance(value, str) and _SERVER_WORD.fullmatch(value) else ""


def _error_code(data: Dict[str, Any]) -> str:
    return server_word(data.get("code"))


def is_token_invalid(status: int, data: Dict[str, Any]) -> bool:
    """Faqat 401 + GATE_TOKEN_INVALID: qurilma o'chirilgan yoki kalit noto'g'ri. Boshqa 401 — vaqtinchalik."""
    return status == 401 and _error_code(data) == TOKEN_INVALID_CODE


def failure_reason(status: int, data: Dict[str, Any]) -> str:
    """Qayta urinsa bo'ladigan javob (403 SCHOOL_SUSPENDED, 429, 5xx, ...) uchun log matni."""
    code = _error_code(data)
    if status == 403 and code == SCHOOL_SUSPENDED_CODE:
        return f"maktab vaqtincha to'xtatilgan ({code}) — kalit saqlanadi"
    return f"server javobi HTTP {status} {code}".strip()


# ----------------------------------------------------------------------------- ish holati


class GateState:
    """Ish holati (status.json va heartbeat uchun). Bir nechta thread yangilaydi — lock bilan."""

    def __init__(self, device_name: str, school_name: str) -> None:
        self._lock = threading.Lock()
        self._data: Dict[str, Any] = {
            "deviceName": device_name,
            "schoolName": school_name,
            "startedAt": time.time(),
            "connected": frozenset(),
            "taps": {},  # o'qigich → (oxirgi tegish ISO, natija)
            "sent": 0,
            "invalidReads": 0,
            "lastHeartbeatAt": None,
            "lastHeartbeatOk": None,
            "lastError": None,
            "lastErrorAt": None,
            "authInvalid": False,
        }

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._data)

    def _update(self, **changes: Any) -> None:
        with self._lock:
            self._data = {**self._data, **changes}

    def set_connected(self, keys: Iterable[str]) -> None:
        self._update(connected=frozenset(keys))

    def tap_sent(self, reader: str, tapped_at: str, result: str) -> None:
        with self._lock:
            taps = {**self._data["taps"], reader: (tapped_at, result)}
            self._data = {**self._data, "taps": taps, "sent": self._data["sent"] + 1, "authInvalid": False}

    def count_invalid(self) -> None:
        with self._lock:
            self._data = {**self._data, "invalidReads": self._data["invalidReads"] + 1}

    def set_error(self, message: str) -> None:
        self._update(lastError=message, lastErrorAt=time.time())

    def set_auth_invalid(self, invalid: bool) -> None:
        self._update(authInvalid=invalid)

    def heartbeat_done(self, ok: bool, device_name: Optional[str] = None) -> None:
        changes: Dict[str, Any] = {"lastHeartbeatAt": time.time(), "lastHeartbeatOk": ok}
        if ok:
            changes["authInvalid"] = False
        if device_name:
            changes["deviceName"] = device_name
        self._update(**changes)


def reader_rows(
    items: List[Tuple[str, Dict[str, str]]], connected: Iterable[str], taps: Dict[str, Tuple[str, str]]
) -> List[Dict[str, Any]]:
    """O'qigichlar holati: avval ulanganlari, keyin o'rganilgan tartibda."""
    online = set(connected)
    rows = []
    for key, info in items:
        last_at, last_result = taps.get(key, (None, None))
        rows.append(
            {
                "key": key,
                "label": str(info.get("label") or key)[:MAX_LABEL_CHARS],
                "connected": key in online,
                "lastTapAt": last_at,
                "lastResult": last_result,
            }
        )
    return sorted(rows, key=lambda row: not row["connected"])


def heartbeat_readers(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Heartbeat uchun: ko'pi bilan 8 ta, faqat shartnomadagi maydonlar."""
    return [{name: row[name] for name in ("key", "label", "connected", "lastTapAt")} for row in rows[:MAX_HEARTBEAT_READERS]]


def tap_result(data: Dict[str, Any]) -> str:
    return server_word(data.get("result")) or "?"


def tap_log_line(label: str, uid: str, data: Dict[str, Any], tapped_epoch: float) -> str:
    """'08:12:45 1-o'qigich: IN (karta ...E5F6)'. Javobdan faqat result va suspicious; to'liq UID yozilmaydi."""
    line = f"{clock_text(tapped_epoch)[-8:]} {label}: {tap_result(data)} (karta {last4(uid)})"
    return line + (" [shubhali]" if data.get("suspicious") is True else "")


# ----------------------------------------------------------------------------- yuboruvchi


class Sender:
    """Navbatni qat'iy FIFO tartibda yuboradi (alohida thread): 200 — o'chiradi, 400 — tashlaydi,
    401 GATE_TOKEN_INVALID — 5 daqiqada bir qayta urinadi, qolgani (403 SCHOOL_SUSPENDED, 429, 5xx,
    tarmoq) — 1 s → 60 s eksponensial kutish. Tegish faqat 200 yoki 400 da navbatdan chiqadi."""

    def __init__(
        self,
        queue: TapQueue,
        api: GateApi,
        clock: Clock,
        state: GateState,
        labels: Callable[[str], str],
        stop: threading.Event,
    ) -> None:
        self.queue, self.api, self.clock, self.state = queue, api, clock, state
        self._labels = labels
        self._stop = stop
        self._wake = threading.Event()
        self._backoff = BACKOFF_MIN_SEC
        self._not_before = 0.0  # monotonic: shu paytgacha yubormaymiz (401 yoki backoff)

    def wake(self) -> None:
        self._wake.set()

    def start(self) -> None:
        threading.Thread(target=self._run, name="sender", daemon=True).start()

    def _run(self) -> None:
        while not self._stop.is_set():
            self._wake.clear()
            try:
                delay = self.step()
            except Exception as exc:  # thread o'lmasin — navbat diskda, keyinroq qayta urinamiz
                log(f"Yuborishda kutilmagan xato: {exc!r}")
                delay = BACKOFF_MAX_SEC
            if delay > 0:
                self._wake.wait(delay)

    def step(self) -> float:
        """Navbat boshidagi bitta tegish bilan ishlaydi; keyingi urinishgacha kutish (s) qaytaradi."""
        wait = self._not_before - time.monotonic()
        if wait > 0:
            return wait
        item = self.queue.head()
        if item is None:
            return SENDER_IDLE_SEC
        kind, epoch = decide_tapped_at(item.tap, self.clock.boot_id, self.clock.offset())
        if kind == WAIT:
            return OFFSET_WAIT_SEC
        if kind == DROP or epoch is None:
            self.queue.drop(item.id)
            log(f"{self._labels(item.tap.reader)}: tegish tashlandi — vaqti noma'lum "
                f"(qurilma qayta yoqilgan, soat sinxron emas) (karta {last4(item.tap.uid)})")
            return 0.0
        return self._send(item, epoch)

    def _send(self, item: QueuedTap, epoch: float) -> float:
        tap = item.tap
        tapped_at = iso_utc(epoch)
        try:
            status, data = self.api.post("/tap", {"uid": tap.uid, "reader": tap.reader, "tappedAt": tapped_at})
        except ApiError as exc:
            return self._retry_later(f"aloqa yo'q: {exc}")
        if status == 200:
            self.queue.delete(item.id)
            self._backoff = BACKOFF_MIN_SEC
            self.state.tap_sent(tap.reader, tapped_at, tap_result(data))
            log(tap_log_line(self._labels(tap.reader), tap.uid, data, epoch))
            return 0.0
        if status == 400:
            self.queue.drop(item.id)
            self._backoff = BACKOFF_MIN_SEC
            log(f"{self._labels(tap.reader)}: server tegishni qabul qilmadi (400 {_error_code(data)}) "
                f"— tashlandi (karta {last4(tap.uid)})")
            return 0.0
        if is_token_invalid(status, data):
            return self._auth_failed()
        return self._retry_later(failure_reason(status, data))

    def _retry_later(self, reason: str) -> float:
        delay = self._backoff
        self._backoff = min(self._backoff * 2, BACKOFF_MAX_SEC)
        self._not_before = time.monotonic() + delay
        self.state.set_error(reason)
        log(f"Yuborilmadi ({reason}) — {delay:.0f} s dan keyin qayta, navbatda {self.queue.size()} ta")
        return delay

    def _auth_failed(self) -> float:
        self._not_before = time.monotonic() + TOKEN_RETRY_SEC
        message = "qurilma o'chirilgan yoki kalit noto'g'ri"
        self.state.set_auth_invalid(True)
        self.state.set_error(message)
        log(f"Server: {message} — 5 daqiqadan keyin qayta urinamiz (navbat saqlanadi). "
            "Kerak bo'lsa paneldan yangi kod oling.")
        return TOKEN_RETRY_SEC


class Store:
    """Ushlangan tegishlarni darhol SQLite'ga yozadi — o'qish thread'i diskni (fsync) kutmasin."""

    def __init__(self, queue: TapQueue, inbox: "Queue[Tap]", on_saved: Callable[[], None], stop: threading.Event) -> None:
        self.queue, self.inbox = queue, inbox
        self._on_saved = on_saved
        self._stop = stop
        self._thread = threading.Thread(target=self._run, name="store", daemon=True)

    def start(self) -> None:
        self._thread.start()

    def join(self, timeout: float) -> None:
        self._thread.join(timeout)

    def _run(self) -> None:
        while True:
            try:
                tap = self.inbox.get(timeout=0.5)
            except Empty:
                if self._stop.is_set():
                    return  # to'xtash: inbox bo'sh — hammasi diskda
                continue
            self._save(tap)

    def _save(self, tap: Tap) -> None:
        while True:
            try:
                self.queue.add(tap)
            except sqlite3.Error as exc:
                log(f"Navbatga yozib bo'lmadi ({exc}) — qayta urinamiz")
                if self._stop.wait(STORE_RETRY_SEC):
                    log(f"{tap.reader}: tegish saqlanmadi (karta {last4(tap.uid)})")
                    return
                continue
            self._on_saved()
            return


class Heartbeat:
    """Darhol, keyin har heartbeatSeconds'da: holatni yuboradi va server soatidan offset oladi."""

    def __init__(
        self,
        api: GateApi,
        clock: Clock,
        state: GateState,
        body: Callable[[], Dict[str, Any]],
        on_success: Callable[[], None],
        stop: threading.Event,
    ) -> None:
        self.api, self.clock, self.state = api, clock, state
        self._body = body
        self._on_success = on_success
        self._stop = stop
        self._retry = HEARTBEAT_RETRY_SEC
        self._ok: Optional[bool] = None

    def start(self) -> None:
        threading.Thread(target=self._run, name="heartbeat", daemon=True).start()

    def _run(self) -> None:
        while not self._stop.is_set():
            try:
                delay = self.beat()
            except Exception as exc:  # thread o'lmasin
                log(f"Heartbeat'da kutilmagan xato: {exc!r}")
                delay = float(DEFAULT_HEARTBEAT_SEC)
            self._stop.wait(delay)

    def beat(self) -> float:
        """Bitta heartbeat; keyingisigacha kutish (s) qaytaradi."""
        body = self._body()
        started = time.monotonic()
        try:
            status, data = self.api.post("/heartbeat", body)
        except ApiError as exc:
            return self._failed(f"aloqa yo'q: {exc}")
        finished = time.monotonic()
        if is_token_invalid(status, data):
            self.state.set_auth_invalid(True)
            self.state.heartbeat_done(False)
            self._transition(False, "qurilma o'chirilgan yoki kalit noto'g'ri")
            return TOKEN_RETRY_SEC
        if status != 200:
            return self._failed(failure_reason(status, data))
        server_epoch = parse_iso(data.get("serverTime"))
        if server_epoch is not None:
            self.clock.learn_offset(server_epoch, started, finished)
        name = data.get("deviceName")
        self.state.heartbeat_done(True, name if isinstance(name, str) else None)
        self._retry = HEARTBEAT_RETRY_SEC
        self._transition(True, "")
        self._on_success()
        return heartbeat_interval(data.get("heartbeatSeconds"))

    def _failed(self, reason: str) -> float:
        self.state.heartbeat_done(False)
        self.state.set_error(reason)
        self._transition(False, reason)
        delay = self._retry
        self._retry = min(self._retry * 2, float(DEFAULT_HEARTBEAT_SEC))
        return delay

    def _transition(self, ok: bool, reason: str) -> None:
        """Logga faqat holat o'zgarganda yozamiz (aloqa yo'qligida har daqiqa emas)."""
        if ok and self._ok is not True:
            log("Server bilan aloqa bor")
        elif not ok and self._ok is not False:
            log(f"Heartbeat: {reason}")
        self._ok = ok


def heartbeat_interval(value: Any) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return float(DEFAULT_HEARTBEAT_SEC)
    return float(min(max(value, MIN_HEARTBEAT_SEC), MAX_HEARTBEAT_SEC))


def run_periodic(stop: threading.Event, interval: float, task: Callable[[], None], name: str) -> None:
    """Har `interval` soniyada `task` (fon thread'i); xato thread'ni o'ldirmaydi."""

    def loop() -> None:
        while not stop.wait(interval):
            try:
                task()
            except Exception as exc:
                log(f"{name}: {exc!r}")

    threading.Thread(target=loop, name=name, daemon=True).start()


# ----------------------------------------------------------------------------- sozlama


@dataclass(frozen=True)
class GateConfig:
    server: str
    device_id: str
    token: str
    device_name: str
    school_name: str

    def to_json(self) -> Dict[str, str]:
        return {
            "server": self.server,
            "deviceId": self.device_id,
            "token": self.token,
            "deviceName": self.device_name,
            "schoolName": self.school_name,
        }


class ConfigError(Exception):
    pass


def config_from_json(data: Any) -> GateConfig:
    if not isinstance(data, dict):
        raise ConfigError("sozlama JSON obyekt emas")
    server = normalize_server(str(data.get("server") or ""))
    token = data.get("token")
    if server is None or not isinstance(token, str) or not token:
        raise ConfigError("sozlamada server yoki kalit yo'q")
    return GateConfig(
        server=server,
        device_id=str(data.get("deviceId") or ""),
        token=token,
        device_name=str(data.get("deviceName") or ""),
        school_name=str(data.get("schoolName") or ""),
    )


def load_config(path: str) -> Optional[GateConfig]:
    """Sozlama yo'q bo'lsa None; buzilgan bo'lsa ConfigError."""
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as exc:
        raise ConfigError(f"{path} o'qilmadi: {exc}") from None
    return config_from_json(data)


def save_config(path: str, config: GateConfig) -> None:
    """0600 rejimda (faqat root o'qiydi): ichida qurilma kaliti bor."""
    os.makedirs(os.path.dirname(path) or ".", mode=0o700, exist_ok=True)
    write_json_atomic(path, config.to_json(), mode=0o600, durable=True)


# ----------------------------------------------------------------------------- xizmat


class Agent:
    """`run` buyrug'i: o'qish (asosiy thread), saqlash, yuborish, heartbeat va holat fayli."""

    def __init__(self, config: GateConfig, state_dir: str, stop: threading.Event) -> None:
        self.config = config
        self.stop = stop
        self.status_path = os.path.join(state_dir, STATUS_FILE)
        self.clock = Clock(read_boot_id())
        self.queue = open_queue(os.path.join(state_dir, QUEUE_FILE))
        self.registry = ReaderRegistry(os.path.join(state_dir, READERS_FILE))
        self.state = GateState(config.device_name, config.school_name)
        self.inbox: "Queue[Tap]" = Queue()
        api = GateApi(config.server, config.token)
        self.sender = Sender(self.queue, api, self.clock, self.state, self.registry.label, stop)
        self.store = Store(self.queue, self.inbox, self.sender.wake, stop)
        self.heartbeat = Heartbeat(api, self.clock, self.state, self.heartbeat_body, self.sender.wake, stop)
        self.capture = Capture(self.registry, self._on_tap, self._on_invalid, idle_wait=stop.wait)
        self._status_error: Optional[str] = None

    def run(self) -> int:
        self.clock.refresh_ntp()
        log(f"Qurilma: «{self.config.device_name}» ({self.config.school_name}), server {self.config.server}; "
            f"navbatda {self.queue.size()} ta tegish")
        self.store.start()
        self.sender.start()
        self.heartbeat.start()
        self.write_status()
        run_periodic(self.stop, STATUS_EVERY_SEC, self.write_status, "status")
        run_periodic(self.stop, NTP_CACHE_SEC, self.clock.refresh_ntp, "ntp")
        try:
            self._capture_loop()
        finally:
            self._shutdown()
        return EXIT_OK

    def _capture_loop(self) -> None:
        next_scan = 0.0
        connected: Set[str] = set()
        while not self.stop.is_set():
            if time.monotonic() >= next_scan:
                self.capture.rescan()
                next_scan = time.monotonic() + RESCAN_SEC
            self.capture.poll(SELECT_TIMEOUT_SEC)
            current = self.capture.connected_keys()
            if current != connected:
                connected = current
                self.state.set_connected(current)

    def _shutdown(self) -> None:
        self.stop.set()
        self.capture.close_all()  # EVIOCGRAB qo'yib yuboriladi
        self.sender.wake()
        self.store.join(SHUTDOWN_JOIN_SEC)  # ushlangan tegishlar diskka yozib bo'linsin
        self.write_status()
        log("Parvoz Gate to'xtadi")

    def _on_tap(self, key: str, uid: str, mono: float) -> None:
        tap = Tap(key, uid, self.clock.boot_id, mono, time.time(), self.clock.wall_synced())
        self.inbox.put(tap)

    def _on_invalid(self, key: str, length: int) -> None:
        self.state.count_invalid()
        log(f"{self.registry.label(key)}: tushunilmagan o'qish ({length} belgi) — o'qigich formati mos emasmi?")

    def _reader_rows(self, snapshot: Dict[str, Any]) -> List[Dict[str, Any]]:
        return reader_rows(self.registry.items(), snapshot["connected"], snapshot["taps"])

    def heartbeat_body(self) -> Dict[str, Any]:
        snapshot = self.state.snapshot()
        return {
            "version": agent_version(),
            "hostname": device_hostname(),
            "uptimeSec": min(system_uptime(), MAX_REPORTED_UPTIME_SEC),
            "queueSize": min(self.queue.size(), MAX_REPORTED_QUEUE),
            "clockSynced": self.clock.wall_synced(),
            "dropped": min(self.queue.dropped(), MAX_REPORTED_DROPPED),
            "readers": heartbeat_readers(self._reader_rows(snapshot)),
        }

    def status_dict(self) -> Dict[str, Any]:
        snapshot = self.state.snapshot()
        return {
            "version": VERSION,
            "updatedAt": iso_utc(time.time()),
            "pid": os.getpid(),
            "startedAt": iso_utc(snapshot["startedAt"]),
            "server": self.config.server,
            "deviceId": self.config.device_id,
            "deviceName": snapshot["deviceName"],
            "schoolName": snapshot["schoolName"],
            "clockSynced": self.clock.wall_synced(),
            "serverOffsetKnown": self.clock.offset() is not None,
            "lastHeartbeatAt": _iso_or_none(snapshot["lastHeartbeatAt"]),
            "lastHeartbeatOk": snapshot["lastHeartbeatOk"],
            "queueSize": self.queue.size(),
            "dropped": self.queue.dropped(),
            "sent": snapshot["sent"],
            "invalidReads": snapshot["invalidReads"],
            "authInvalid": snapshot["authInvalid"],
            "lastError": snapshot["lastError"],
            "lastErrorAt": _iso_or_none(snapshot["lastErrorAt"]),
            "readers": self._reader_rows(snapshot),
        }

    def write_status(self) -> None:
        try:
            write_json_atomic(self.status_path, self.status_dict())
            self._status_error = None
        except (OSError, sqlite3.Error) as exc:
            if str(exc) != self._status_error:
                log(f"{self.status_path} yozilmadi: {exc}")
                self._status_error = str(exc)


def _iso_or_none(epoch: Optional[float]) -> Optional[str]:
    return None if epoch is None else iso_utc(epoch)


def acquire_lock(path: str) -> Optional[int]:
    """Bir vaqtda faqat bitta agent (aks holda ikkalasi bir tegishni yuborishi mumkin)."""
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o644)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        os.close(fd)
        return None
    return fd


def wait_for_config(path: str, stop: threading.Event) -> Optional[GateConfig]:
    """Qurilma ulanmagan bo'lsa — kutamiz (systemd qayta-qayta ishga tushirmasin)."""
    reported = ""
    while not stop.is_set():
        try:
            config = load_config(path)
            problem = "" if config else "Qurilma hali maktabga ulanmagan — kod bilan ulang: sudo parvoz-gate pair KOD"
        except ConfigError as exc:
            config, problem = None, f"Sozlama yaroqsiz ({exc}) — qayta ulang: sudo parvoz-gate pair KOD"
        if config is not None:
            return config
        if problem != reported:
            log(problem)
            reported = problem
        stop.wait(CONFIG_POLL_SEC)
    return None


def install_signal_handlers(stop: threading.Event) -> None:
    def handle(signum: int, frame: Any) -> None:
        stop.set()

    signal.signal(signal.SIGTERM, handle)
    signal.signal(signal.SIGINT, handle)


# ----------------------------------------------------------------------------- buyruqlar


def cmd_pair(code: str, server: Optional[str]) -> int:
    normalized = normalize_pair_code(code)
    if normalized is None:
        say_error("Kod noto'g'ri: 8 ta belgi bo'lishi kerak, masalan ABCD-EFGH. Kodni maktab panelidagi "
                  "«Kirish nuqtalari» → «Qurilma qo'shish» oynasidan oling.")
        return EXIT_BAD_CODE
    base = normalize_server(server or DEFAULT_SERVER)
    if base is None:
        say_error(f"Server manzili noto'g'ri (faqat https): {server} (masalan {DEFAULT_SERVER})")
        return EXIT_BAD_CODE
    body = {"code": normalized, "hostname": device_hostname(), "version": agent_version()}
    try:
        status, data = GateApi(base).post("/pair", body)
    except ApiError as exc:
        say_error(f"Serverga ulanib bo'lmadi ({base}): {exc}. Internetni tekshirib, qayta urinib ko'ring.")
        return EXIT_ERROR
    if status == 400 and _error_code(data) == CODE_INVALID_CODE:
        say_error("Kod noto'g'ri, muddati o'tgan yoki allaqachon ishlatilgan. Maktab panelida "
                  "«Kirish nuqtalari» → «Qurilma qo'shish» orqali yangi kod oling.")
        return EXIT_BAD_CODE
    if status == 403 and _error_code(data) == SCHOOL_SUSPENDED_CODE:
        say_error("Maktab vaqtincha to'xtatilgan — qurilmani ulab bo'lmaydi. Parvoz bilan bog'laning.")
        return EXIT_ERROR
    if status != 200:
        say_error(f"Server qurilmani ulamadi (HTTP {status} {_error_code(data)}). Birozdan keyin qayta urinib ko'ring.")
        return EXIT_ERROR
    return _finish_pairing(base, data)


def _finish_pairing(base: str, data: Dict[str, Any]) -> int:
    try:
        config = config_from_json({**data, "server": base})
    except ConfigError:
        say_error("Server javobida qurilma kaliti yo'q — birozdan keyin qayta urinib ko'ring.")
        return EXIT_ERROR
    path = config_path()
    try:
        save_config(path, config)
    except OSError as exc:
        say_error(f"Sozlamani yozib bo'lmadi ({path}): {exc.strerror or exc}. Buyruqni sudo bilan ishga tushiring.")
        return EXIT_ERROR
    print(f"Qurilma ulandi: «{config.device_name or '?'}» — {config.school_name or '?'}")
    restart_service_if_running()
    return EXIT_OK


def restart_service_if_running() -> None:
    """Ishlab turgan xizmat yangi kalitni olsin (faqat root va standart sozlama yo'lida)."""
    if os.environ.get("PARVOZ_GATE_CONFIG") or os.geteuid() != 0 or shutil.which("systemctl") is None:
        return
    try:
        subprocess.run(["systemctl", "try-restart", SERVICE_NAME], timeout=30, check=False,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except (OSError, subprocess.SubprocessError):
        pass


def cmd_run() -> int:
    state_dir = state_dir_path()
    os.makedirs(state_dir, mode=0o700, exist_ok=True)  # navbatda to'liq UID bor
    lock_fd = acquire_lock(os.path.join(state_dir, LOCK_FILE))
    if lock_fd is None:
        say_error("Parvoz Gate allaqachon ishlayapti (boshqa nusxa). Holat: sudo parvoz-gate status")
        return EXIT_ERROR
    stop = threading.Event()
    install_signal_handlers(stop)
    log(f"Parvoz Gate {VERSION} ishga tushdi (Python {sys.version.split()[0]})")
    config = wait_for_config(config_path(), stop)
    if config is None:
        return EXIT_OK
    return Agent(config, state_dir, stop).run()


def cmd_status() -> int:
    path = os.path.join(state_dir_path(), STATUS_FILE)
    try:
        with open(path, encoding="utf-8") as handle:
            status = json.load(handle)
    except FileNotFoundError:
        status = None
    except (OSError, ValueError) as exc:
        print(f"Holat faylini o'qib bo'lmadi ({path}): {exc}. Buyruqni sudo bilan ishga tushiring.")
        return EXIT_OK
    if not isinstance(status, dict):
        print(f"Holat fayli yo'q ({path}) — xizmat hali ishga tushmagan.")
        print(_config_hint())
        return EXIT_OK
    for line in format_status(status, time.time()):
        print(line)
    return EXIT_OK


def _config_hint() -> str:
    try:
        config = load_config(config_path())
    except ConfigError as exc:
        return f"Sozlama o'qilmadi ({exc}). sudo bilan ishga tushiring yoki qayta ulang: sudo parvoz-gate pair KOD"
    if config is None:
        return "Qurilma hali ulanmagan: sudo parvoz-gate pair KOD"
    return (f"Qurilma ulangan: «{config.device_name}» — {config.school_name}. "
            "Xizmatni tekshiring: sudo systemctl status parvoz-gate")


def format_status(status: Dict[str, Any], now: float) -> List[str]:
    """status.json → odam o'qiydigan qatorlar (sof funksiya)."""
    updated = parse_iso(status.get("updatedAt"))
    age = None if updated is None else max(0.0, now - updated)
    if age is not None and age <= STALE_STATUS_SEC:
        state = f"ishlayapti (holat {age:.0f} s oldin yangilangan)"
    else:
        state = "XIZMAT ISHLAMAYAPTI — holat eskirgan (sudo systemctl status parvoz-gate)"
    lines = [
        f"Parvoz Gate {status.get('version') or '?'} — {state}",
        f"Qurilma:     {status.get('deviceName') or '?'} — {status.get('schoolName') or '?'}",
        f"Server:      {status.get('server') or '?'}",
        _heartbeat_line(status),
        "Soat:        " + ("NTP bilan sinxron" if status.get("clockSynced") else "NTP bilan sinxron emas")
        + ("; server vaqti ma'lum" if status.get("serverOffsetKnown") else "; server vaqti hali noma'lum"),
        f"Navbat:      {status.get('queueSize', 0)} ta tegish yuborilishini kutmoqda",
        f"Tashlangan:  {status.get('dropped', 0)} ta;  yuborilgan: {status.get('sent', 0)} ta;  "
        f"tushunilmagan o'qish: {status.get('invalidReads', 0)} ta",
    ]
    lines += _reader_lines(status.get("readers"))
    if status.get("authInvalid"):
        lines.append("DIQQAT: qurilma o'chirilgan yoki kalit noto'g'ri — paneldan yangi kod oling va qayta ulang.")
    if status.get("lastError"):
        lines.append(f"Oxirgi xato:  {status['lastError']} ({clock_text(parse_iso(status.get('lastErrorAt')))})")
    return lines


def _heartbeat_line(status: Dict[str, Any]) -> str:
    when = clock_text(parse_iso(status.get("lastHeartbeatAt")))
    verdict = {True: "muvaffaqiyatli", False: "muvaffaqiyatsiz"}.get(status.get("lastHeartbeatOk"), "hali bo'lmagan")
    return f"Aloqa:       oxirgi heartbeat {when} — {verdict}"


def _reader_lines(readers: Any) -> List[str]:
    if not isinstance(readers, list) or not readers:
        return ["O'qigichlar: hali yo'q — har bir o'qigichga bitta karta tegizing"]
    lines = ["O'qigichlar:"]
    for row in readers:
        if not isinstance(row, dict):
            continue
        link = "ulangan" if row.get("connected") else "uzilgan"
        last = parse_iso(row.get("lastTapAt"))
        tap = f"oxirgi tegish {clock_text(last)} ({row.get('lastResult') or '?'})" if last else "bu ishda tegish yo'q"
        lines.append(f"  {row.get('label', '?')} [{row.get('key', '?')}] — {link}, {tap}")
    return lines


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="parvoz-gate", description="Parvoz Gate — maktab kirishidagi USB NFC o'qigichlar")
    parser.add_argument("--version", action="version", version=VERSION)
    commands = parser.add_subparsers(dest="command")
    pair = commands.add_parser("pair", help="qurilmani maktabga ulash (kod — paneldan)")
    pair.add_argument("code", help="ulash kodi, masalan ABCD-EFGH")
    pair.add_argument("--server", default=None, help=f"server manzili (standart: {DEFAULT_SERVER})")
    commands.add_parser("run", help="xizmat (systemd ishga tushiradi)")
    commands.add_parser("status", help="holatni ko'rsatish")
    return parser


def _safe_streams() -> None:
    """Terminal UTF-8 bo'lmasa ham «», — belgilari dasturni yiqitmasin."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            try:
                reconfigure(errors="backslashreplace")
            except (ValueError, OSError):
                pass


def main(argv: Optional[List[str]] = None) -> int:
    _safe_streams()
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.command == "pair":
        return cmd_pair(args.code, args.server)
    if args.command == "run":
        return cmd_run()
    if args.command == "status":
        return cmd_status()
    parser.print_help()
    return EXIT_BAD_CODE


if __name__ == "__main__":
    sys.exit(main())
