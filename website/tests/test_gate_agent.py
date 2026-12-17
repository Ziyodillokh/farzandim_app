"""Parvoz Gate agenti (website/public/gate/) testlari: o'qish, UID, navbat, vaqt, server, o'rnatuvchi.

Ishga tushirish: python3 -m unittest discover -s website/tests -v
Tashqi tarmoq ishlatilmaydi: server — shu jarayondagi http.server (127.0.0.1).
"""
import contextlib
import errno
import hashlib
import importlib.util
import io
import json
import os
import re
import shutil
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from itertools import zip_longest
from pathlib import Path
from unittest import mock
from urllib.parse import urlparse

GATE_DIR = Path(__file__).resolve().parents[1] / "public" / "gate"
PUBLIC = GATE_DIR.parent
AGENT_PATH = GATE_DIR / "parvoz_gate.py"
INSTALL_SH = GATE_DIR / "install.sh"


def _load_agent():
    spec = importlib.util.spec_from_file_location("parvoz_gate", AGENT_PATH)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # dataclass'lar modulni sys.modules orqali topadi
    previous, sys.dont_write_bytecode = sys.dont_write_bytecode, True  # public/ ichida __pycache__ bo'lmasin
    try:
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode = previous
    return module


gate = _load_agent()

CHAR_CODES = {
    "1": 2, "2": 3, "3": 4, "4": 5, "5": 6, "6": 7, "7": 8, "8": 9, "9": 10, "0": 11,
    "A": 30, "B": 48, "C": 46, "D": 32, "E": 18, "F": 33, ":": 39,
}
ENTER, KPENTER, TAB, LEFTSHIFT, MINUS, SPACE, KEY_Q, KEY_S, KEY_U = 28, 96, 15, 42, 12, 57, 16, 31, 22
KEYPAD_DIGITS = [82, 79, 80, 81, 75, 76, 77, 71, 72, 73]  # KP0..KP9
NFC24_SAMPLE = "04e11184a0157b"  # NFC24.PL «NFC UID 7B reader» (7BR20UUSB): 14 ta kichik hex, keyin Enter


def codes(text):
    """Matn → evdev tugma kodlari. Kichik harf ham Shift'siz o'sha tugma (KEY_A..KEY_F)."""
    return [CHAR_CODES[char.upper()] for char in text]


def feed(parser, key_codes, start=1000.0, gap=0.010, mono=50.0):
    """Tugmalarni `gap` oraliq bilan bosadi; yakunlangan o'qishlar ro'yxatini qaytaradi."""
    finished = []
    for index, code in enumerate(key_codes):
        raw = parser.key(code, start + index * gap, mono + index * gap)
        if raw is not None:
            finished.append(raw)
    return finished


def tap(uid="04A1B2C3", boot="boot-A", mono=100.0, wall=1_700_000_000.0, synced=False, reader="usb-1.2"):
    return gate.Tap(reader, uid, boot, mono, wall, synced)


def quiet(func, *args):
    """Funksiyani logini ushlab chaqiradi → (natija, log matni)."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        result = func(*args)
    return result, out.getvalue()


def closed_port_url():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    return "http://127.0.0.1:%d" % port


PROC_SAMPLE = """I: Bus=0019 Vendor=0000 Product=0001 Version=0000
N: Name="Power Button"
P: Phys=LNXPWRBN/button/input0
S: Sysfs=/devices/LNXSYSTM:00/LNXPWRBN:00/input/input0
U: Uniq=
H: Handlers=kbd event0
B: PROP=0
B: EV=3
B: KEY=10000000000000 0

I: Bus=0003 Vendor=ffff Product=0035 Version=0110
N: Name="Sycreader RFID Technology Co., Ltd SYC ID&IC USB Reader"
P: Phys=usb-0000:01:00.0-1.2/input0
S: Sysfs=/devices/platform/scb/fd500000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0/usb1/1-1/1-1.2/1-1.2:1.0/0003:FFFF:0035.0001/input/input7
U: Uniq=08FF20140315
H: Handlers=sysrq kbd leds event7
B: PROP=0
B: EV=120013
B: KEY=1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe
B: MSC=10
B: LED=1f

I: Bus=0003 Vendor=046d Product=c077 Version=0111
N: Name="Logitech USB Optical Mouse"
P: Phys=usb-0000:01:00.0-1.4/input0
S: Sysfs=/devices/platform/scb/fd500000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0/usb1/1-1/1-1.4/1-1.4:1.0/0003:046D:C077.0003/input/input9
U: Uniq=
H: Handlers=mouse0 event9
B: PROP=0
B: EV=17
B: KEY=ff0000 0 0 0 0
B: REL=903
B: MSC=10

"""

SECOND_READER = """
I: Bus=0003 Vendor=ffff Product=0035 Version=0110
N: Name="Sycreader RFID Technology Co., Ltd SYC ID&IC USB Reader"
P: Phys=usb-0000:01:00.0-1.3/input0
S: Sysfs=/devices/platform/scb/fd500000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0/usb1/1-1/1-1.3/1-1.3:1.0/0003:FFFF:0035.0002/input/input8
U: Uniq=08FF20140316
H: Handlers=sysrq kbd leds event8
B: EV=120013
"""

# Ikkita bir xil o'qigich: VID:PID ham, nomi ham bir xil (nomi hatto "klaviatura") — farqi faqat USB porti.
NFC24_READERS = """I: Bus=0003 Vendor=1a2c Product=0a0b Version=0110
N: Name="USB Keyboard"
P: Phys=usb-0000:01:00.0-1.2/input0
S: Sysfs=/devices/platform/scb/fd500000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0/usb1/1-1/1-1.2/1-1.2:1.0/0003:1A2C:0A0B.0004/input/input12
U: Uniq=
H: Handlers=sysrq kbd leds event12
B: EV=120013

I: Bus=0003 Vendor=1a2c Product=0a0b Version=0110
N: Name="USB Keyboard"
P: Phys=usb-0000:01:00.0-1.3/input0
S: Sysfs=/devices/platform/scb/fd500000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0/usb1/1-1/1-1.3/1-1.3:1.0/0003:1A2C:0A0B.0005/input/input13
U: Uniq=
H: Handlers=sysrq kbd leds event13
B: EV=120013
"""

KEY_12 = "usb-0000:01:00.0-1.2"  # Raspberry Pi 4, 1.2-port
KEY_13 = "usb-0000:01:00.0-1.3"


def candidates(text):
    """eventN → InputDevice (o'qigich bo'lishi mumkin bo'lganlar)."""
    return {device.event: device for device in gate.parse_input_devices(text) if device.is_candidate}


def usb_device(port, vendor="ffff", product="0035", name="USB Reader", event="event7"):
    phys = "usb-0000:01:00.0-%s/input0" % port
    return gate.InputDevice("0003", vendor, product, name, phys, ("sysrq", "kbd", "leds", event))


class ProcDevicesTest(unittest.TestCase):
    def test_only_usb_keyboards_are_candidates(self):
        devices = gate.parse_input_devices(PROC_SAMPLE)
        self.assertEqual([d.name for d in devices],
                         ["Power Button", "Sycreader RFID Technology Co., Ltd SYC ID&IC USB Reader", "Logitech USB Optical Mouse"])
        found = [d for d in devices if d.is_candidate]
        self.assertEqual(len(found), 1)
        reader = found[0]
        self.assertEqual((reader.bus, reader.vendor, reader.product), ("0003", "ffff", "0035"))
        self.assertEqual(reader.phys, "usb-0000:01:00.0-1.2/input0")
        self.assertEqual(reader.event, "event7")
        self.assertEqual(reader.key, KEY_12)

    def test_power_button_and_mouse_are_skipped(self):
        devices = {d.name: d for d in gate.parse_input_devices(PROC_SAMPLE)}
        self.assertFalse(devices["Power Button"].is_candidate)  # kbd bor, lekin USB emas
        self.assertFalse(devices["Logitech USB Optical Mouse"].is_candidate)  # USB, lekin kbd yo'q
        self.assertEqual(devices["Logitech USB Optical Mouse"].event, "event9")

    def test_empty_or_garbage_text(self):
        self.assertEqual(gate.parse_input_devices(""), [])
        self.assertEqual(gate.parse_input_devices("salom\n\n\nN: Name=\"x\"\n"), [])


class ReaderKeyTest(unittest.TestCase):
    def test_controller_and_port_from_phys(self):
        cases = {
            "usb-0000:01:00.0-1.2/input0": KEY_12,  # Raspberry Pi 4 (VL805)
            "usb-3f980000.usb-1.1.3/input0": "usb-3f980000.usb-1.1.3",  # Raspberry Pi 3
            "usb-xhci-hcd.0.auto-1.4.2/input1": "usb-xhci-hcd.0.auto-1.4.2",  # nomida tire bor kontroller
            "usb-0000:00:14.0-3/input0": "usb-0000:00:14.0-3",  # oddiy kompyuter
            "usb-0000:00:14.0-7": "usb-0000:00:14.0-7",
        }
        for phys, expected in cases.items():
            self.assertEqual(gate.reader_key(phys, "ffff", "0035"), expected, phys)

    def test_same_port_number_on_two_controllers_gets_two_keys(self):
        # Raspberry Pi 5: ikki xHCI kontroller, har birida '1' porti — ikki o'qigich bitta bo'lib qolmasin.
        first = gate.reader_key("usb-xhci-hcd.0-1/input0", "ffff", "0035")
        second = gate.reader_key("usb-xhci-hcd.1-1/input0", "ffff", "0035")
        self.assertEqual((first, second), ("usb-xhci-hcd.0-1", "usb-xhci-hcd.1-1"))

    def test_long_or_odd_controller_name_falls_back_to_port(self):
        self.assertEqual(gate.reader_key("usb-" + "a" * 40 + "-1.2/input0", "ffff", "0035"), "usb-1.2")
        self.assertEqual(gate.reader_key("usb-dummy_hcd.0-1/input0", "ffff", "0035"), "usb-dummy_hcd.0-1")
        self.assertEqual(gate.reader_key("usb-my+hcd 0-1/input0", "ffff", "0035"), "usb-1")  # server rad etadigan belgi

    def test_fallback_to_vendor_product(self):
        self.assertEqual(gate.reader_key("", "FFFF", "0035"), "usb-ffff-0035")
        self.assertEqual(gate.reader_key("LNXPWRBN/button/input0", "1a2b", "3c4d"), "usb-1a2b-3c4d")

    def test_keys_match_server_pattern(self):
        for phys in ("usb-0000:01:00.0-1.2/input0", "", "usb-x-" + "1." * 20 + "1/input0", "weird//phys"):
            key = gate.reader_key(phys, "ffff", "0035")
            self.assertRegex(key, r"^[A-Za-z0-9._:-]{1,32}$", phys)


class UidTest(unittest.TestCase):
    def test_hex_uids(self):
        self.assertEqual(gate.normalize_reader_uid("04a1b2c3"), "04A1B2C3")
        self.assertEqual(gate.normalize_reader_uid("04A1B2C3D4E5F6"), "04A1B2C3D4E5F6")
        self.assertEqual(gate.normalize_reader_uid("0102030405060708090A"), "0102030405060708090A")

    def test_nfc24_seven_byte_lowercase_hex(self):
        self.assertEqual(gate.normalize_reader_uid(NFC24_SAMPLE), "04E11184A0157B")

    def test_digit_only_hex_lengths_stay_hex(self):
        # Faqat 10/15/16/17 xonali raqamlar o'nlik deb o'giriladi; 8/14/20 ta raqam — bu hex.
        for raw in ("12345678", "12345678901234", "12345678901234567890"):
            self.assertEqual(gate.normalize_reader_uid(raw), raw)

    def test_separators_are_removed(self):
        self.assertEqual(gate.normalize_reader_uid("04:de:5f:1e:ac:c0:40"), "04DE5F1EACC040")
        self.assertEqual(gate.normalize_reader_uid("04-DE-5F-1E"), "04DE5F1E")
        self.assertEqual(gate.normalize_reader_uid(" 04de5f1eacc040 "), "04DE5F1EACC040")

    def test_decimal_4_bytes(self):
        self.assertEqual(gate.normalize_reader_uid("0123456789"), "075BCD15")
        self.assertEqual(gate.normalize_reader_uid("4294967295"), "FFFFFFFF")
        self.assertIsNone(gate.normalize_reader_uid("4294967296"))  # 4 baytga sig'maydi

    def test_decimal_7_bytes(self):
        self.assertEqual(gate.normalize_reader_uid("012345678901234"), "000B3A73CE2FF2")
        self.assertEqual(gate.normalize_reader_uid("1234567890123456"), "0462D53C8ABAC0")
        self.assertEqual(gate.normalize_reader_uid("72057594037927935"), "FFFFFFFFFFFFFF")
        self.assertIsNone(gate.normalize_reader_uid("72057594037927936"))  # 7 baytga sig'maydi

    def test_garbage(self):
        for raw in ("", "salom", "04:de", "123456789", "12345678901", "0123 456789", "P-1234", "０１２３４５６７８９"):
            self.assertIsNone(gate.normalize_reader_uid(raw), raw)


class ParserTest(unittest.TestCase):
    def test_fast_burst_with_enter(self):
        parser = gate.BurstParser()
        self.assertEqual(feed(parser, codes("04A1B2C3D4E5F6") + [ENTER]), ["04A1B2C3D4E5F6"])
        self.assertEqual(parser.buffer, "")

    def test_nfc24_sample_lowercase_hex_then_enter(self):
        parser = gate.BurstParser()
        raws = feed(parser, codes(NFC24_SAMPLE) + [ENTER], gap=0.004)
        self.assertEqual(raws, ["04E11184A0157B"])
        self.assertEqual(gate.normalize_reader_uid(raws[0]), "04E11184A0157B")
        self.assertEqual(parser.other_key_mono, float("-inf"))  # a–f — UID belgisi, "boshqa tugma" emas

    def test_shift_uppercase_hex_gives_the_same_uid(self):
        shifted = []
        for char in "04E11184A0157B":
            shifted += ([LEFTSHIFT] if char.isalpha() else []) + codes(char)
        self.assertEqual(feed(gate.BurstParser(), shifted + [ENTER], gap=0.004), ["04E11184A0157B"])

    def test_burst_without_enter_finishes_on_idle(self):
        parser = gate.BurstParser()
        self.assertEqual(feed(parser, codes("0123456789"), gap=0.008, mono=50.0), [])
        last = 50.0 + 9 * 0.008
        self.assertIsNone(parser.idle(last + 0.100))
        self.assertEqual(parser.idle(last + 0.151), "0123456789")
        self.assertIsNone(parser.idle(last + 1.0))

    def test_slow_human_typing_is_rejected(self):
        parser = gate.BurstParser()
        self.assertEqual(feed(parser, codes("0123456789") + [ENTER], gap=0.120), [])
        self.assertEqual(parser.buffer, "9")  # har bir belgi yangi buferni boshlagan
        raw = parser.idle(50.0 + 11 * 0.120)
        self.assertEqual(raw, "9")
        self.assertIsNone(gate.normalize_reader_uid(raw))

    def test_other_key_resets_buffer(self):
        parser = gate.BurstParser()
        self.assertEqual(feed(parser, codes("04A1") + [KEY_Q] + codes("B2C3D4E5") + [ENTER]), ["B2C3D4E5"])

    def test_shift_ignored_and_keypad_digits(self):
        parser = gate.BurstParser()
        key_codes = [LEFTSHIFT, KEYPAD_DIGITS[0], LEFTSHIFT] + KEYPAD_DIGITS[1:] + [KPENTER]
        self.assertEqual(feed(parser, key_codes), ["0123456789"])

    def test_separators_and_tab(self):
        parser = gate.BurstParser()
        key_codes = codes("04") + [MINUS] + codes("A1") + [SPACE] + codes("B2") + codes(":") + codes("C3") + [TAB]
        raws = feed(parser, key_codes)
        self.assertEqual(raws, ["04:A1:B2:C3"])
        self.assertEqual(gate.normalize_reader_uid(raws[0]), "04A1B2C3")

    def test_key_map_matches_browser_kiosk_wedge(self):
        # school-panel/src/features/cards/card-wedge.ts (e.code): Digit/Numpad → raqam, KeyA–F → harf,
        # Minus/NumpadSubtract/Semicolon/Space → ':', Enter/NumpadEnter/Tab → oxiri, Shift/CapsLock/NumLock → e'tiborsiz.
        browser = {**{code: char for char, code in CHAR_CODES.items() if char != ":"},
                   **{code: str(digit) for digit, code in enumerate(KEYPAD_DIGITS)},
                   MINUS: ":", 74: ":", 39: ":", SPACE: ":"}
        self.assertEqual(gate.KEY_CHARS, browser)
        self.assertEqual(gate.END_KEYS, frozenset({ENTER, KPENTER, TAB}))
        self.assertEqual(gate.IGNORED_KEYS, frozenset({LEFTSHIFT, 54, 58, 69}))
        self.assertEqual(feed(gate.BurstParser(), codes("04") + [74] + codes("A1B2C3") + [ENTER]), ["04:A1B2C3"])

    def test_late_enter_does_not_finish_but_idle_does(self):
        parser = gate.BurstParser()
        feed(parser, codes("04A1B2C3"))
        last_at, last_mono = 1000.0 + 7 * 0.010, 50.0 + 7 * 0.010
        self.assertIsNone(parser.key(ENTER, last_at + 0.100, last_mono + 0.100))
        self.assertEqual(parser.idle(last_mono + 0.151), "04A1B2C3")

    def test_overflow_discards_rest_of_burst_until_enter(self):
        parser = gate.BurstParser()
        feed(parser, codes("04A1B2"), start=1000.0)
        parser.overflow(60.0)  # SYN_DROPPED: o'rtadagi belgilar yo'qoldi, qolgan 8 tasi "to'g'ri" UID'ga o'xshaydi
        self.assertEqual(feed(parser, codes("D4E5F601") + [ENTER], start=1000.2, mono=60.0), [])
        self.assertEqual(feed(parser, codes("04A1B2C3") + [ENTER], start=1001.0, mono=61.0), ["04A1B2C3"])

    def test_overflow_without_enter_ends_on_idle(self):
        parser = gate.BurstParser()
        parser.overflow(60.0)
        feed(parser, codes("D4E5F601"), start=1000.0, mono=60.0)
        self.assertTrue(parser.waiting(60.3))
        self.assertIsNone(parser.idle(60.3))
        self.assertFalse(parser.broken)
        self.assertEqual(feed(parser, codes("04A1B2C3") + [ENTER], start=1001.0, mono=61.0), ["04A1B2C3"])

    def test_two_interleaved_devices_stay_separate(self):
        parsers = {"a": gate.BurstParser(), "b": gate.BurstParser()}
        streams = {"a": codes("04A1B2C3D4E5F6") + [ENTER], "b": codes("0123456789") + [ENTER]}
        finished = []
        for index in range(15):  # a: 0, 10, 20 ms ...; b: 5, 15, 25 ms ... — bitta oqimda aralashardi
            for name, shift in (("a", 0.0), ("b", 0.005)):
                if index < len(streams[name]):
                    at = 1000.0 + index * 0.010 + shift
                    raw = parsers[name].key(streams[name][index], at, at - 950.0)
                    if raw is not None:
                        finished.append((name, raw))
        self.assertEqual(sorted(finished), [("a", "04A1B2C3D4E5F6"), ("b", "0123456789")])


class RegistryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.path = os.path.join(self.tmp, "readers.json")

    def test_learns_in_order_and_persists_identity(self):
        registry = gate.ReaderRegistry(self.path)
        first, second = usb_device("1.2"), usb_device("1.3", event="event8")
        self.assertEqual(registry.learn(first), "1-o'qigich")
        self.assertEqual(registry.learn(second), "2-o'qigich")
        self.assertEqual(registry.learn(first), "1-o'qigich")
        with open(self.path, encoding="utf-8") as handle:
            data = json.load(handle)
        self.assertEqual(list(data), [KEY_12, KEY_13])
        saved = data[KEY_13]
        self.assertEqual((saved["label"], saved["vendor"], saved["product"], saved["phys"]),
                         ("2-o'qigich", "ffff", "0035", "usb-0000:01:00.0-1.3/input0"))
        again = gate.ReaderRegistry(self.path)  # qayta yoqilgandan keyin
        self.assertTrue(again.is_reader(second))
        self.assertTrue(again.is_reader(usb_device("1.3", vendor="FFFF", event="event21")))  # boshqa eventN ham
        self.assertEqual(again.label(KEY_13), "2-o'qigich")
        self.assertEqual(again.label("usb-9"), "usb-9")

    def test_other_hardware_in_reader_port_is_not_a_reader(self):
        registry = gate.ReaderRegistry(self.path)
        registry.learn(usb_device("1.2"))
        keyboard = usb_device("1.2", vendor="046d", product="c31c", name="Logitech USB Keyboard")
        self.assertFalse(registry.is_reader(keyboard))
        self.assertFalse(registry.is_reader(usb_device("1.4")))  # bir xil model, lekin o'rganilmagan port

    def test_replaced_reader_keeps_port_label(self):
        registry = gate.ReaderRegistry(self.path)
        old, new = usb_device("1.2"), usb_device("1.2", vendor="08ff", product="0009")
        registry.learn(old)
        self.assertEqual(registry.learn(new), "1-o'qigich")
        self.assertTrue(registry.is_reader(new))
        self.assertFalse(registry.is_reader(old))
        self.assertEqual(len(registry.items()), 1)

    def test_corrupt_file_starts_empty(self):
        Path(self.path).write_text("{buzuq", encoding="utf-8")
        registry, logs = quiet(gate.ReaderRegistry, self.path)
        self.assertEqual(registry.items(), [])
        self.assertIn("readers.json", logs)


class QueueTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.path = os.path.join(self.tmp, "queue.db")

    def test_fifo_and_persistent_drop_counter(self):
        queue = gate.TapQueue(self.path)
        ids = [queue.add(tap(uid)) for uid in ("04A1B2C3", "04A1B2C4", "04A1B2C5")]
        self.assertEqual(queue.size(), 3)
        self.assertEqual((queue.head().id, queue.head().tap.uid), (ids[0], "04A1B2C3"))
        queue.delete(ids[0])
        self.assertEqual(queue.head().tap.uid, "04A1B2C4")
        queue.drop(ids[1])
        self.assertEqual(queue.head().tap.uid, "04A1B2C5")
        self.assertEqual(queue.dropped(), 1)
        queue.close()
        reopened = gate.TapQueue(self.path)
        self.addCleanup(reopened.close)
        self.assertEqual((reopened.size(), reopened.dropped()), (1, 1))
        self.assertEqual(reopened._db.execute("PRAGMA journal_mode").fetchone()[0], "wal")
        self.assertEqual(reopened._db.execute("PRAGMA synchronous").fetchone()[0], 2)  # FULL

    def test_row_round_trip(self):
        queue = gate.TapQueue(self.path)
        self.addCleanup(queue.close)
        original = gate.Tap(KEY_13, "04A1B2C3D4E5F6", "boot-B", 123.456, 1_765_000_000.25, True)
        queue.add(original)
        self.assertEqual(queue.head().tap, original)
        columns = [row[1] for row in queue._db.execute("PRAGMA table_info(taps)")]
        self.assertEqual(columns, ["id", "reader", "uid", "boot_id", "mono", "wall", "wall_synced", "created"])

    def test_corrupt_database_is_moved_aside(self):
        Path(self.path).write_bytes(b"bu sqlite emas" * 100)
        queue, logs = quiet(gate.open_queue, self.path)
        self.addCleanup(queue.close)
        self.assertEqual(queue.size(), 0)
        self.assertTrue(any(name.startswith("queue.db.broken-") for name in os.listdir(self.tmp)))
        self.assertIn("buzilgan", logs)


class TappedAtDecisionTest(unittest.TestCase):
    def test_same_boot_with_offset_uses_monotonic(self):
        self.assertEqual(gate.decide_tapped_at(tap(mono=100.0), "boot-A", 1000.0), (gate.SEND, 1100.0))
        self.assertEqual(gate.decide_tapped_at(tap(mono=100.0, synced=True), "boot-A", 1000.0), (gate.SEND, 1100.0))

    def test_synced_wall_clock(self):
        self.assertEqual(gate.decide_tapped_at(tap(wall=5000.0, synced=True), "boot-B", None), (gate.SEND, 5000.0))
        self.assertEqual(gate.decide_tapped_at(tap(wall=5000.0, synced=True), "boot-A", None), (gate.SEND, 5000.0))
        self.assertEqual(gate.decide_tapped_at(tap(wall=5000.0, synced=True), "boot-B", 1000.0), (gate.SEND, 5000.0))

    def test_same_boot_without_offset_waits(self):
        self.assertEqual(gate.decide_tapped_at(tap(synced=False), "boot-A", None), (gate.WAIT, None))

    def test_older_boot_untrusted_clock_is_dropped(self):
        self.assertEqual(gate.decide_tapped_at(tap(synced=False), "boot-B", None), (gate.DROP, None))
        self.assertEqual(gate.decide_tapped_at(tap(synced=False), "boot-B", 1000.0), (gate.DROP, None))


class HelpersTest(unittest.TestCase):
    def test_iso_round_trip(self):
        self.assertEqual(gate.iso_utc(1_800_000_005.5), "2027-01-15T08:00:05.500Z")
        self.assertAlmostEqual(gate.parse_iso("2027-01-15T08:00:05.500Z"), 1_800_000_005.5, places=3)
        self.assertAlmostEqual(gate.parse_iso("2027-01-15T13:00:05.5+05:00"), 1_800_000_005.5, places=3)
        for bad in (None, 5, "", "kecha", "2027-13-40T00:00:00Z"):
            self.assertIsNone(gate.parse_iso(bad), bad)

    def test_pair_code_and_server(self):
        self.assertEqual(gate.normalize_pair_code(" abcd-efgh "), "ABCD-EFGH")
        self.assertEqual(gate.normalize_pair_code("ABCDEFGH"), "ABCD-EFGH")
        for bad in ("ABC", "ABCD-EFG0", "ABCD-EFGI", "ABCDEFGHJ"):
            self.assertIsNone(gate.normalize_pair_code(bad), bad)
        self.assertEqual(gate.normalize_server("https://farzandimedu.uz/"), "https://farzandimedu.uz")
        self.assertIsNone(gate.normalize_server("farzandimedu.uz"))
        # Kalit ochiq tarmoqda yurmasin: http faqat shu kompyuterning o'zi (sinov serveri) uchun.
        for local in ("http://127.0.0.1:8080", "http://localhost:3000", "http://[::1]:3000"):
            self.assertEqual(gate.normalize_server(local + "/"), local)
        for bad in ("http://farzandimedu.uz", "http://127.evil.uz", "http://10.0.0.5", "ftp://farzandimedu.uz"):
            self.assertIsNone(gate.normalize_server(bad), bad)

    def test_heartbeat_interval_is_clamped(self):
        self.assertEqual(gate.heartbeat_interval(60), 60.0)
        self.assertEqual(gate.heartbeat_interval(1), float(gate.MIN_HEARTBEAT_SEC))
        self.assertEqual(gate.heartbeat_interval(None), float(gate.DEFAULT_HEARTBEAT_SEC))
        self.assertEqual(gate.heartbeat_interval(True), float(gate.DEFAULT_HEARTBEAT_SEC))

    def test_reader_rows_connected_first_and_heartbeat_limits(self):
        items = [("usb-%d" % n, {"label": "%d-o'qigich" % n + "x" * 50}) for n in range(1, 11)]
        rows = gate.reader_rows(items, {"usb-10"}, {"usb-10": ("2026-12-17T03:12:45.123Z", "IN")})
        self.assertEqual(rows[0]["key"], "usb-10")
        self.assertEqual(rows[0]["lastResult"], "IN")
        sent = gate.heartbeat_readers(rows)
        self.assertEqual(len(sent), 8)
        self.assertEqual(set(sent[0]), {"key", "label", "connected", "lastTapAt"})
        self.assertTrue(all(len(row["label"]) <= 40 for row in sent))

    def test_server_status_classification(self):
        self.assertTrue(gate.is_token_invalid(401, {"code": "GATE_TOKEN_INVALID"}))
        for status, data in ((401, {}), (401, {"code": "UNAUTHORIZED"}), (403, {"code": "GATE_TOKEN_INVALID"})):
            self.assertFalse(gate.is_token_invalid(status, data), (status, data))
        self.assertIn("to'xtatilgan", gate.failure_reason(403, {"code": "SCHOOL_SUSPENDED"}))
        self.assertEqual(gate.failure_reason(429, {"code": "THROTTLED"}), "server javobi HTTP 429 THROTTLED")
        self.assertEqual(gate.failure_reason(502, {"code": "x\nSOXTA QATOR"}), "server javobi HTTP 502")


# ----------------------------------------------------------------------------- evdev (pipe bilan)


def event_bytes(sec_float, etype, code, value):
    sec = int(sec_float)
    return struct.pack(gate.EVENT_FORMAT, sec, int(round((sec_float - sec) * 1_000_000)), etype, code, value)


KEYSTROKE_BYTES = 5 * gate.EVENT_SIZE  # bitta tugma: MSC_SCAN, bosish, SYN, qo'yib yuborish, SYN


def key_events(key_codes, start, gap=0.010):
    """Haqiqiy evdev kabi: MSC_SCAN + bosish + SYN, so'ng qo'yib yuborish + SYN."""
    data = b""
    for index, code in enumerate(key_codes):
        at = start + index * gap
        data += event_bytes(at, 4, 4, 0x70000 + code) + event_bytes(at, 1, code, 1) + event_bytes(at, 0, 0, 0)
        data += event_bytes(at + 0.002, 1, code, 0) + event_bytes(at + 0.002, 0, 0, 0)
    return data


def chunks(data, size, shift=0):
    """Baytlarni bo'laklarga bo'ladi; shift > 0 bo'lsa har bir bo'lak hodisa o'rtasida uziladi."""
    bounds = [0] + list(range(shift or size, len(data), size)) + [len(data)]
    return [data[start:end] for start, end in zip(bounds, bounds[1:]) if start < end]


class FakeDevices:
    """/dev/input/eventN o'rniga pipe: yozish uchi testda, o'qish uchini agent ochadi va yopadi."""

    def __init__(self):
        self.pipes = {}

    def open(self, path):
        read_fd, write_fd = os.pipe()
        os.set_blocking(read_fd, False)
        self.pipes[os.path.basename(path)] = (read_fd, write_fd)
        return read_fd

    def fd(self, event):
        return self.pipes[event][0]

    def write(self, event, data):
        os.write(self.pipes[event][1], data)

    def unplug(self, event):
        os.close(self.pipes[event][1])
        self.pipes[event] = (self.pipes[event][0], None)

    def close(self):
        for _, write_fd in self.pipes.values():
            if write_fd is not None:
                os.close(write_fd)


class CaptureTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.registry = gate.ReaderRegistry(os.path.join(self.tmp, "readers.json"))
        self.taps, self.invalid = [], []
        self.now = [100.0]
        self.listing = PROC_SAMPLE + SECOND_READER
        self.devices, self.grabbed, self.capture = self.make_capture(self.registry)

    def make_capture(self, registry):
        devices, grabbed = FakeDevices(), []
        capture = gate.Capture(
            registry,
            lambda key, uid, mono: self.taps.append((key, uid)),
            lambda key, length: self.invalid.append((key, length)),
            list_devices=lambda: self.listing,
            opener=devices.open,
            grabber=grabbed.append,
            monotonic=lambda: self.now[0],
            idle_wait=lambda seconds: None,
        )
        self.addCleanup(devices.close)
        self.addCleanup(capture.close_all)  # avval agent o'qish uchlarini yopadi
        return devices, grabbed, capture

    def run_quiet(self, func, *args):
        return quiet(func, *args)[1]

    def test_two_readers_are_learned_grabbed_and_kept_apart(self):
        logs = self.run_quiet(self.capture.rescan)
        self.assertEqual(self.capture.connected_keys(), set())  # hali o'qigich deb tanilmagan
        self.assertEqual(self.grabbed, [])  # noma'lum qurilmalar egallanmaydi
        self.assertIn("USB qurilma topildi", logs)
        self.devices.write("event7", key_events(codes("04A1B2C3D4E5F6") + [ENTER], 1000.000))
        self.devices.write("event8", key_events(codes("0123456789") + [ENTER], 1000.005))
        logs = self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual(sorted(self.taps), [(KEY_12, "04A1B2C3D4E5F6"), (KEY_13, "075BCD15")])
        self.assertEqual(sorted(self.grabbed), sorted([self.devices.fd("event7"), self.devices.fd("event8")]))
        self.assertEqual(self.capture.connected_keys(), {KEY_12, KEY_13})
        self.assertEqual({self.registry.label(KEY_12), self.registry.label(KEY_13)}, {"1-o'qigich", "2-o'qigich"})
        self.assertIn("Yangi o'qigich", logs)
        self.assertNotIn("04A1B2C3D4E5F6", logs)

    def test_two_nfc24_readers_typing_at_the_same_moment(self):
        self.listing = NFC24_READERS
        self.run_quiet(self.capture.rescan)
        self.assertEqual((self.capture.connected_keys(), self.grabbed), (set(), []))
        # Ikkala o'qigich aynan bir xil paytda yozadi; o'qish bo'laklari (biri hodisa o'rtasida) aralashib keladi.
        stream_a = key_events(codes(NFC24_SAMPLE) + [ENTER], 1000.0, gap=0.004)
        stream_b = key_events(codes("045c1d2a6b4e80") + [ENTER], 1000.0, gap=0.004)
        logs = ""
        for part_a, part_b in zip_longest(chunks(stream_a, KEYSTROKE_BYTES, shift=7), chunks(stream_b, KEYSTROKE_BYTES)):
            if part_a:
                self.devices.write("event12", part_a)
            if part_b:
                self.devices.write("event13", part_b)
            logs += self.run_quiet(self.capture.poll, 0.0)
        self.assertEqual(sorted(self.taps), [(KEY_12, "04E11184A0157B"), (KEY_13, "045C1D2A6B4E80")])
        self.assertEqual(self.invalid, [])
        self.assertEqual(sorted(self.grabbed), sorted([self.devices.fd("event12"), self.devices.fd("event13")]))
        self.assertEqual({self.registry.label(KEY_12), self.registry.label(KEY_13)}, {"1-o'qigich", "2-o'qigich"})
        self.assertIn("1a2c:0a0b", logs)
        for uid in (NFC24_SAMPLE, "04E11184A0157B", "045c1d2a6b4e80", "045C1D2A6B4E80"):
            self.assertNotIn(uid, logs)
        # Qayta yoqilgandan keyin (eventN boshqacha): saqlangan o'qigichlar karta kutmasdan darhol egallanadi.
        self.listing = NFC24_READERS.replace("event12", "event3").replace("event13", "event4")
        devices, grabbed, capture = self.make_capture(gate.ReaderRegistry(self.registry.path))
        self.run_quiet(capture.rescan)
        self.assertEqual(sorted(grabbed), sorted([devices.fd("event3"), devices.fd("event4")]))
        self.assertEqual(capture.connected_keys(), {KEY_12, KEY_13})

    def test_unknown_device_without_enter_is_never_learned(self):
        self.run_quiet(self.capture.rescan)
        self.devices.write("event7", key_events(codes("0123456789"), 1000.0, gap=0.005))
        self.run_quiet(self.capture.poll, 0.5)
        self.now[0] += 0.2
        logs = self.run_quiet(self.capture.poll, 0.0)
        self.assertEqual((self.taps, self.grabbed, self.registry.items()), ([], [], []))
        self.assertIn("Enter'siz", logs)
        self.assertNotIn("0123456789", logs)

    def test_known_reader_without_enter_finishes_after_idle(self):
        self.registry.learn(candidates(PROC_SAMPLE)["event7"])
        self.run_quiet(self.capture.rescan)
        self.devices.write("event7", key_events(codes("0123456789"), 1000.0, gap=0.005))
        self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual(self.taps, [])
        self.now[0] += 0.2
        self.run_quiet(self.capture.poll, 0.0)
        self.assertEqual(self.taps, [(KEY_12, "075BCD15")])

    def test_known_reader_is_grabbed_when_opened(self):
        self.registry.learn(candidates(PROC_SAMPLE)["event7"])
        self.run_quiet(self.capture.rescan)
        self.assertEqual(self.grabbed, [self.devices.fd("event7")])
        self.assertEqual(self.capture.connected_keys(), {KEY_12})

    def test_keyboard_plugged_into_reader_port_is_not_grabbed(self):
        self.registry.learn(candidates(PROC_SAMPLE)["event7"])
        self.listing = PROC_SAMPLE.replace("Vendor=ffff Product=0035", "Vendor=046d Product=c31c")
        logs = self.run_quiet(self.capture.rescan)
        self.assertEqual((self.grabbed, self.capture.connected_keys()), ([], set()))
        self.assertIn("046d:c31c", logs)

    def test_keyboard_typing_is_never_learned_or_sent(self):
        self.run_quiet(self.capture.rescan)
        # Odam konsolda buyruq yozib (harflar), so'ng parolni juda tez terdi — bu o'qigich emas.
        self.devices.write("event7", key_events([KEY_S, KEY_U] + [ENTER], 990.0, gap=0.150))
        self.devices.write("event7", key_events(codes("12345678") + [ENTER], 1000.0, gap=0.030))
        logs = self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual((self.taps, self.grabbed, self.invalid), ([], [], []))
        self.assertEqual(self.registry.items(), [])
        self.assertIn("oddiy klaviatura", logs)
        self.assertNotIn("12345678", logs)

    def test_invalid_burst_from_reader_is_counted_without_content(self):
        self.registry.learn(candidates(PROC_SAMPLE)["event7"])
        self.run_quiet(self.capture.rescan)
        self.devices.write("event7", key_events(codes("123456789012") + [ENTER], 1000.0))
        self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual((self.taps, self.invalid), ([], [(KEY_12, 12)]))

    def test_kernel_overflow_never_sends_a_partial_uid(self):
        self.registry.learn(candidates(PROC_SAMPLE)["event7"])
        self.run_quiet(self.capture.rescan)
        dropped = event_bytes(1000.03, gate.EV_SYN, gate.SYN_DROPPED, 0)
        # Yo'qolgandan keyin qolgan 8 belgi + Enter to'g'ri 4 baytli UID'ga o'xshaydi — yuborilmasligi shart.
        burst = key_events(codes("04E1"), 1000.0) + dropped + key_events(codes("1184A015") + [ENTER], 1000.2)
        self.devices.write("event7", burst)
        logs = self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual((self.taps, self.invalid), ([], []))
        self.assertIn("SYN_DROPPED", logs)
        self.devices.write("event7", key_events(codes(NFC24_SAMPLE) + [ENTER], 1001.0))
        self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual(self.taps, [(KEY_12, "04E11184A0157B")])

    def test_unplug_and_rescan_close_devices(self):
        for device in candidates(PROC_SAMPLE + SECOND_READER).values():
            self.registry.learn(device)
        self.run_quiet(self.capture.rescan)
        self.assertEqual(self.capture.connected_keys(), {KEY_12, KEY_13})
        self.devices.unplug("event8")
        logs = self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual(self.capture.connected_keys(), {KEY_12})
        self.assertIn("uzildi", logs)
        self.listing = PROC_SAMPLE.replace("event7", "event17")  # qayta ulandi: yangi tugun
        self.run_quiet(self.capture.rescan)
        self.assertEqual(self.capture.connected_keys(), {KEY_12})
        self.assertIn(self.devices.fd("event17"), self.grabbed)

    def test_unplug_enodev_is_a_plain_disconnect(self):
        # Haqiqiy Linux'da sug'urilgan qurilmaning read() i ENODEV beradi (pipe esa EOF beradi).
        for device in candidates(PROC_SAMPLE).values():
            self.registry.learn(device)
        self.run_quiet(self.capture.rescan)
        self.assertEqual(self.capture.connected_keys(), {KEY_12})
        self.devices.write("event7", b"x")  # select uyg'onsin
        with mock.patch.object(gate.os, "read", side_effect=OSError(errno.ENODEV, "No such device")):
            logs = self.run_quiet(self.capture.poll, 0.5)
        self.assertEqual(self.capture.connected_keys(), set())
        self.assertIn("uzildi", logs)
        self.assertNotIn("xato", logs)


# ----------------------------------------------------------------------------- HTTP (lokal server)


class FakeServer:
    """127.0.0.1 dagi HTTP server: oldindan berilgan javoblarni qaytaradi, so'rovlarni yozib boradi."""

    def __init__(self):
        self.requests, self.responses = [], []
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), self._handler())
        self.httpd.daemon_threads = True
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.url = "http://127.0.0.1:%d" % self.httpd.server_address[1]

    def _handler(self):
        server = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                length = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(length) or b"{}")
                headers = {key.lower(): value for key, value in self.headers.items()}
                server.requests.append((self.path, headers, body))
                status, payload, *extra = server.responses.pop(0) if server.responses else (500, {"code": "NO_SCRIPT"})
                data = json.dumps(payload).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                for key, value in (extra[0] if extra else {}).items():
                    self.send_header(key, value)
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):  # yo'naltirishga ergashilsa so'rov shu yerga keladi
                server.requests.append((self.path, {key.lower(): value for key, value in self.headers.items()}, None))
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()

            def log_message(self, *args):
                pass

        return Handler

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class HttpTestCase(unittest.TestCase):
    def setUp(self):
        env = mock.patch.dict(os.environ, {"no_proxy": "*", "NO_PROXY": "*"})
        env.start()
        self.addCleanup(env.stop)
        self.server = FakeServer()
        self.addCleanup(self.server.close)
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)


class GateApiTest(HttpTestCase):
    def test_redirect_is_not_followed_so_the_token_stays_home(self):
        other = FakeServer()
        self.addCleanup(other.close)
        self.server.responses = [(302, {}, {"Location": other.url + "/steal"})]
        status, _ = gate.GateApi(self.server.url, "pgk_" + "A" * 43).post("/tap", {"uid": "04A1B2C3"})
        self.assertEqual(status, 302)  # Sender buni qayta urinish deb biladi — tegish navbatda qoladi
        self.assertEqual(other.requests, [])


class SenderTest(HttpTestCase):
    TOKEN = "gt_SECRET_TOKEN_42"
    OFFSET_BASE = 1_800_000_000.0  # 2027-01-15 08:00:00 UTC = 13:00:00 Toshkent

    def setUp(self):
        super().setUp()
        self.queue = gate.TapQueue(os.path.join(self.tmp, "queue.db"))
        self.addCleanup(self.queue.close)
        self.clock = gate.Clock("boot-A", ntp_check=lambda: False)
        self.clock.learn_offset(self.OFFSET_BASE, 100.0, 100.0)  # offset = server − 100
        self.state = gate.GateState("Asosiy kirish", "12-maktab")
        self.api = gate.GateApi(self.server.url, self.TOKEN)
        self.sender = self.make_sender(self.api)
        self.queue.add(tap("04A1B2C3D4E5F6", mono=105.5))

    def make_sender(self, api):
        return gate.Sender(self.queue, api, self.clock, self.state, lambda key: "1-o'qigich", threading.Event())

    def step(self):
        return quiet(self.sender.step)

    def test_200_deletes_row_and_logs_only_result(self):
        self.server.responses.append((200, {"result": "IN", "time": "08:12", "suspicious": False,
                                            "status": "LATE", "holder": "STUDENT"}))
        delay, logs = self.step()
        self.assertEqual((delay, self.queue.size()), (0.0, 0))
        path, headers, body = self.server.requests[0]
        self.assertEqual(path, "/api/school/gate/tap")
        self.assertEqual(headers["authorization"], "Bearer " + self.TOKEN)
        expected_at = gate.iso_utc(self.OFFSET_BASE + 5.5)
        self.assertEqual(body, {"uid": "04A1B2C3D4E5F6", "reader": "usb-1.2", "tappedAt": expected_at})
        self.assertEqual(self.state.snapshot()["taps"]["usb-1.2"], (expected_at, "IN"))
        self.assertIn("13:00:05 1-o'qigich: IN (karta ...E5F6)", logs)
        for hidden in ("04A1B2C3D4E5F6", "SECRET", "08:12", "LATE", "STUDENT", "shubhali"):
            self.assertNotIn(hidden, logs)

    def test_suspicious_tap_is_marked(self):
        self.server.responses.append((200, {"result": "OUT", "time": "08:13", "suspicious": True,
                                            "status": None, "holder": "STAFF"}))
        _, logs = self.step()
        self.assertIn("1-o'qigich: OUT (karta ...E5F6) [shubhali]", logs)

    def test_nfc24_uid_is_sent_as_upper_hex(self):
        self.queue.delete(self.queue.head().id)
        self.queue.add(tap(gate.normalize_reader_uid(NFC24_SAMPLE), mono=106.0))
        self.server.responses.append((200, {"result": "IN", "suspicious": False}))
        _, logs = self.step()
        self.assertEqual(self.server.requests[0][2]["uid"], "04E11184A0157B")
        self.assertIn("(karta ...157B)", logs)

    def test_400_drops_row(self):
        self.server.responses.append((400, {"code": "TAP_TOO_OLD"}))
        delay, logs = self.step()
        self.assertEqual((delay, self.queue.size(), self.queue.dropped()), (0.0, 0, 1))
        self.assertIn("tashlandi", logs)

    def test_401_token_invalid_keeps_queue_and_waits_five_minutes(self):
        self.server.responses.append((401, {"code": "GATE_TOKEN_INVALID"}))
        delay, logs = self.step()
        self.assertEqual((delay, self.queue.size()), (gate.TOKEN_RETRY_SEC, 1))
        self.assertIn("qurilma o'chirilgan yoki kalit noto'g'ri", logs)
        self.assertTrue(self.state.snapshot()["authInvalid"])
        again, _ = self.step()  # yangi tegish uyg'otsa ham — 5 daqiqa o'tmaguncha so'rov yo'q
        self.assertGreater(again, gate.TOKEN_RETRY_SEC - 5)
        self.assertEqual(len(self.server.requests), 1)

    def test_401_without_token_code_is_temporary(self):
        self.server.responses.append((401, {"message": "Unauthorized"}))
        delay, _ = self.step()
        self.assertEqual((delay, self.queue.size()), (1.0, 1))
        self.assertFalse(self.state.snapshot()["authInvalid"])

    def test_403_school_suspended_keeps_token_and_row_with_backoff(self):
        self.server.responses.extend([(403, {"code": "SCHOOL_SUSPENDED"}), (403, {"code": "SCHOOL_SUSPENDED"})])
        delay, logs = self.step()
        self.assertEqual((delay, self.queue.size()), (1.0, 1))
        self.assertIn("to'xtatilgan", logs)
        self.sender._not_before = 0.0  # kutish tugadi deb hisoblaymiz
        delay, _ = self.step()
        self.assertEqual((delay, self.queue.size(), self.queue.dropped()), (2.0, 1, 0))
        snapshot = self.state.snapshot()
        self.assertFalse(snapshot["authInvalid"])
        self.assertIn("SCHOOL_SUSPENDED", snapshot["lastError"])

    def test_500_backs_off_exponentially(self):
        self.server.responses.extend([(500, {}), (503, {})])
        delay, _ = self.step()
        self.assertEqual((delay, self.queue.size()), (1.0, 1))
        waiting, _ = self.step()
        self.assertGreater(waiting, 0.0)
        self.assertEqual(len(self.server.requests), 1)
        self.sender._not_before = 0.0  # kutish tugadi deb hisoblaymiz
        delay, _ = self.step()
        self.assertEqual((delay, self.queue.size()), (2.0, 1))

    def test_network_error_keeps_row(self):
        self.sender = self.make_sender(gate.GateApi(closed_port_url(), self.TOKEN))
        delay, logs = self.step()
        self.assertEqual((delay, self.queue.size()), (1.0, 1))
        self.assertIn("aloqa yo'q", self.state.snapshot()["lastError"])
        self.assertNotIn("SECRET", logs)

    def test_waits_for_offset_and_drops_untrusted_old_boot(self):
        self.clock = gate.Clock("boot-A", ntp_check=lambda: False)  # offset hali noma'lum
        self.sender = self.make_sender(self.api)
        delay, _ = self.step()
        self.assertEqual((delay, self.queue.size()), (gate.OFFSET_WAIT_SEC, 1))
        self.clock = gate.Clock("boot-NEW", ntp_check=lambda: False)  # qurilma qayta yoqildi
        self.sender = self.make_sender(self.api)
        delay, logs = self.step()
        self.assertEqual((delay, self.queue.size(), self.queue.dropped()), (0.0, 0, 1))
        self.assertEqual(self.server.requests, [])
        self.assertIn("tashlandi", logs)


class HeartbeatTest(HttpTestCase):
    def setUp(self):
        super().setUp()
        self.clock = gate.Clock("boot-A", ntp_check=lambda: True)
        self.state = gate.GateState("Asosiy kirish", "12-maktab")
        self.woke = []
        self.body = {"version": gate.VERSION, "hostname": "gate-1", "uptimeSec": 5, "queueSize": 0,
                     "clockSynced": True, "dropped": 0, "readers": []}

    def make(self, url):
        return gate.Heartbeat(gate.GateApi(url, "tok"), self.clock, self.state, lambda: dict(self.body),
                              lambda: self.woke.append(True), threading.Event())

    def test_success_learns_server_offset(self):
        server_time = "2026-12-17T03:12:45.123Z"
        self.server.responses.append((200, {"serverTime": server_time, "deviceName": "Bosh kirish", "heartbeatSeconds": 45}))
        delay, _ = quiet(self.make(self.server.url).beat)
        self.assertEqual(delay, 45.0)
        path, headers, body = self.server.requests[0]
        self.assertEqual((path, headers["authorization"], body), ("/api/school/gate/heartbeat", "Bearer tok", self.body))
        self.assertAlmostEqual(time.monotonic() + self.clock.offset(), gate.parse_iso(server_time), delta=2.0)
        snapshot = self.state.snapshot()
        self.assertEqual((snapshot["deviceName"], snapshot["lastHeartbeatOk"]), ("Bosh kirish", True))
        self.assertEqual(self.woke, [True])  # kutib turgan tegishlar yuborilsin

    def test_401_and_network_errors(self):
        self.server.responses.append((401, {"code": "GATE_TOKEN_INVALID"}))
        delay, _ = quiet(self.make(self.server.url).beat)
        self.assertEqual(delay, gate.TOKEN_RETRY_SEC)
        self.assertTrue(self.state.snapshot()["authInvalid"])
        offline = self.make(closed_port_url())
        delays = [quiet(offline.beat)[0] for _ in range(3)]
        self.assertEqual(delays, [5.0, 10.0, 20.0])
        self.assertIsNone(self.clock.offset())
        self.assertFalse(self.state.snapshot()["lastHeartbeatOk"])

    def test_suspended_school_and_unknown_401_back_off_without_unpairing(self):
        self.server.responses.extend([(403, {"code": "SCHOOL_SUSPENDED"}), (403, {"code": "SCHOOL_SUSPENDED"}), (401, {})])
        heartbeat = self.make(self.server.url)
        first, logs = quiet(heartbeat.beat)
        delays = [first] + [quiet(heartbeat.beat)[0] for _ in range(2)]
        self.assertEqual(delays, [5.0, 10.0, 20.0])
        self.assertIn("to'xtatilgan", logs)
        snapshot = self.state.snapshot()
        self.assertEqual((snapshot["authInvalid"], snapshot["lastHeartbeatOk"]), (False, False))
        self.assertIn("HTTP 401", snapshot["lastError"])


class AgentStatusTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        config = gate.GateConfig("https://farzandimedu.uz", "dev-1", "gt_SECRET_TOKEN_42", "Asosiy kirish", "12-maktab")
        self.agent = gate.Agent(config, self.tmp, threading.Event())
        self.addCleanup(self.agent.queue.close)

    def test_heartbeat_body_and_status_file_have_no_token(self):
        for number in range(1, 11):
            self.agent.registry.learn(usb_device("1.%d" % number))
        body = self.agent.heartbeat_body()
        self.assertEqual(set(body), {"version", "hostname", "uptimeSec", "queueSize", "clockSynced", "dropped", "readers"})
        self.assertEqual(len(body["readers"]), 8)
        self.assertEqual(body["readers"][0],
                         {"key": "usb-0000:01:00.0-1.1", "label": "1-o'qigich", "connected": False, "lastTapAt": None})
        self.agent.write_status()
        text = Path(self.tmp, "status.json").read_text(encoding="utf-8")
        self.assertNotIn("SECRET", text)
        status = json.loads(text)
        self.assertEqual((status["deviceName"], status["queueSize"], len(status["readers"])), ("Asosiy kirish", 0, 10))

    def test_heartbeat_values_fit_server_limits(self):
        with mock.patch.object(gate.socket, "gethostname", return_value="h" * 100), \
                mock.patch.object(gate, "VERSION", "1.0.0+" + "x" * 40), \
                mock.patch.object(self.agent.queue, "size", return_value=5_000_000):
            body = self.agent.heartbeat_body()
        self.assertEqual((body["hostname"], body["version"]), ("h" * 64, ("1.0.0+" + "x" * 40)[:32]))
        self.assertEqual(body["queueSize"], 1_000_000)


# ----------------------------------------------------------------------------- buyruqlar


def run_main(*argv):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = gate.main(list(argv))
    return code, out.getvalue(), err.getvalue()


PAIRED = {"deviceId": "dev-1", "token": "gt_SECRET_TOKEN_42", "deviceName": "Asosiy kirish",
          "schoolName": "12-maktab", "heartbeatSeconds": 60}


class PairCommandTest(HttpTestCase):
    def setUp(self):
        super().setUp()
        self.config_path = os.path.join(self.tmp, "etc", "config.json")
        env = mock.patch.dict(os.environ, {"PARVOZ_GATE_CONFIG": self.config_path})
        env.start()
        self.addCleanup(env.stop)

    def test_pair_writes_private_config_and_never_prints_token(self):
        self.server.responses.append((200, dict(PAIRED)))
        code, out, err = run_main("pair", "abcd efgh", "--server", self.server.url + "/")
        self.assertEqual(code, 0, err)
        self.assertEqual(stat.S_IMODE(os.stat(self.config_path).st_mode), 0o600)
        with open(self.config_path, encoding="utf-8") as handle:
            saved = json.load(handle)
        self.assertEqual(saved, {"server": self.server.url, "deviceId": "dev-1", "token": "gt_SECRET_TOKEN_42",
                                 "deviceName": "Asosiy kirish", "schoolName": "12-maktab"})
        self.assertIn("Asosiy kirish", out)
        self.assertIn("12-maktab", out)
        self.assertNotIn("SECRET", out + err)
        path, headers, body = self.server.requests[0]
        self.assertEqual(path, "/api/school/gate/pair")
        self.assertEqual((body["code"], body["version"]), ("ABCD-EFGH", gate.VERSION))
        self.assertTrue(body["hostname"])
        self.assertNotIn("authorization", headers)

    def test_pair_truncates_hostname_and_version(self):
        self.server.responses.append((200, dict(PAIRED)))
        with mock.patch.object(gate.socket, "gethostname", return_value="h" * 100), \
                mock.patch.object(gate, "VERSION", "1.0.0+" + "x" * 40):
            code, _, err = run_main("pair", "ABCD-EFGH", "--server", self.server.url)
        self.assertEqual(code, 0, err)
        body = self.server.requests[0][2]
        self.assertEqual((body["hostname"], body["version"]), ("h" * 64, ("1.0.0+" + "x" * 40)[:32]))

    def test_invalid_code_exits_2_without_config(self):
        self.server.responses.append((400, {"code": "GATE_CODE_INVALID", "message": "bad"}))
        code, out, err = run_main("pair", "ABCD-EFGH", "--server", self.server.url)
        self.assertEqual(code, 2)
        self.assertIn("yangi kod", err)
        self.assertFalse(os.path.exists(self.config_path))

    def test_suspended_school_exits_1_without_config(self):
        self.server.responses.append((403, {"code": "SCHOOL_SUSPENDED", "message": "School is suspended"}))
        code, _, err = run_main("pair", "ABCD-EFGH", "--server", self.server.url)
        self.assertEqual(code, 1)
        self.assertIn("to'xtatilgan", err)
        self.assertFalse(os.path.exists(self.config_path))

    def test_malformed_code_is_rejected_locally(self):
        for bad in ("ABC", "ABCD-EFG0"):
            code, _, err = run_main("pair", bad, "--server", self.server.url)
            self.assertEqual(code, 2, bad)
            self.assertIn("8 ta belgi", err)
        self.assertEqual(self.server.requests, [])

    def test_server_unreachable_exits_1(self):
        code, _, err = run_main("pair", "ABCD-EFGH", "--server", closed_port_url())
        self.assertEqual(code, 1)
        self.assertIn("Serverga ulanib bo'lmadi", err)
        self.assertFalse(os.path.exists(self.config_path))


class StatusCommandTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp)
        env = mock.patch.dict(os.environ, {"PARVOZ_GATE_STATE_DIR": self.tmp,
                                           "PARVOZ_GATE_CONFIG": os.path.join(self.tmp, "config.json")})
        env.start()
        self.addCleanup(env.stop)

    def write_status(self, updated_ago=2.0):
        now = time.time()
        status = {
            "version": gate.VERSION, "updatedAt": gate.iso_utc(now - updated_ago), "deviceName": "Asosiy kirish",
            "schoolName": "12-maktab", "server": "https://farzandimedu.uz", "clockSynced": True, "serverOffsetKnown": True,
            "lastHeartbeatAt": gate.iso_utc(now - 10), "lastHeartbeatOk": True, "queueSize": 3, "dropped": 1, "sent": 10,
            "invalidReads": 0, "authInvalid": False, "lastError": "aloqa yo'q: timed out", "lastErrorAt": gate.iso_utc(now - 60),
            "readers": [
                {"key": KEY_12, "label": "1-o'qigich", "connected": True, "lastTapAt": gate.iso_utc(now - 30), "lastResult": "IN"},
                {"key": KEY_13, "label": "2-o'qigich", "connected": False, "lastTapAt": None, "lastResult": None},
            ],
        }
        Path(self.tmp, "status.json").write_text(json.dumps(status), encoding="utf-8")
        Path(self.tmp, "config.json").write_text(json.dumps({"server": "https://x.uz", "token": "SECRET"}), encoding="utf-8")

    def test_prints_human_summary(self):
        self.write_status()
        code, out, _ = run_main("status")
        self.assertEqual(code, 0)
        for needle in ("ishlayapti", "Asosiy kirish — 12-maktab", "muvaffaqiyatli", "3 ta tegish",
                       "1-o'qigich [%s] — ulangan" % KEY_12, "(IN)", "2-o'qigich [%s] — uzilgan" % KEY_13,
                       "aloqa yo'q: timed out"):
            self.assertIn(needle, out)
        self.assertNotIn("SECRET", out)

    def test_stale_status_is_flagged(self):
        self.write_status(updated_ago=600)
        code, out, _ = run_main("status")
        self.assertEqual(code, 0)
        self.assertIn("ISHLAMAYAPTI", out)

    def test_missing_status_file(self):
        code, out, _ = run_main("status")
        self.assertEqual(code, 0)
        self.assertIn("Holat fayli yo'q", out)
        self.assertIn("pair KOD", out)


# ----------------------------------------------------------------------------- tarqatiladigan fayllar


class _Refs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []  # (teg, atribut, qiymat, rel)

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        for key in ("href", "src"):
            if values.get(key):
                self.refs.append((tag, key, values[key], values.get("rel") or ""))


def resolve_public(url_path):
    """nginx kabi: $uri, $uri.html, $uri/index.html."""
    rel = url_path.lstrip("/")
    return any(path.is_file() for path in (PUBLIC / rel, PUBLIC / (rel + ".html"), PUBLIC / rel / "index.html"))


class DistributionTest(unittest.TestCase):
    def test_sha256sums_matches_agent(self):
        entries = {}
        for line in (GATE_DIR / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
            match = re.fullmatch(r"([0-9a-f]{64})  (\S+)", line)
            self.assertIsNotNone(match, line)
            entries[match.group(2)] = match.group(1)
        self.assertIn("parvoz_gate.py", entries)
        for name, digest in entries.items():
            self.assertEqual(hashlib.sha256((GATE_DIR / name).read_bytes()).hexdigest(), digest,
                             f"{name}: SHA256SUMS eskirgan — `cd website/public/gate && sha256sum parvoz_gate.py > SHA256SUMS`")

    def test_agent_runs_as_script(self):
        result = subprocess.run([sys.executable, str(AGENT_PATH), "--version"], stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, universal_newlines=True, timeout=30, check=False)
        self.assertEqual((result.returncode, result.stdout.strip()), (0, gate.VERSION), result.stderr)

    def test_install_script_syntax(self):
        result = subprocess.run(["sh", "-n", str(INSTALL_SH)], stderr=subprocess.PIPE, universal_newlines=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)

    @unittest.skipUnless(shutil.which("shellcheck"), "shellcheck o'rnatilmagan")
    def test_install_script_shellcheck(self):
        result = subprocess.run(["shellcheck", "-s", "sh", str(INSTALL_SH)], stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, universal_newlines=True, check=False)
        self.assertEqual(result.returncode, 0, result.stdout)

    def test_install_script_contents(self):
        text = INSTALL_SH.read_text(encoding="utf-8")
        for needle in (
            "set -eu", 'BASE="${PARVOZ_GATE_BASE:-https://farzandimedu.uz}"', '"$BASE/gate/parvoz_gate.py"',
            '"$BASE/gate/SHA256SUMS"', "sha256sum -c", "/opt/parvoz-gate/parvoz_gate.py", "/usr/local/bin/parvoz-gate",
            'exec python3 /opt/parvoz-gate/parvoz_gate.py "$@"', "/etc/systemd/system/parvoz-gate.service",
            'pair "$CODE" --server "$BASE"', "apt-get update && apt-get install -y python3", "install -d -m 0700",
            "systemctl daemon-reload && systemctl enable parvoz-gate && systemctl restart parvoz-gate",
            # Yangi Ubuntu Desktop / Debian'da curl yo'q — wget bilan ham yuklaydi.
            'curl -fsSL --proto-redir =https --retry 3 -o "$2" "$1"', 'wget -q --tries=3 -O "$2" "$1"',
            # Navbatda to'liq UID bor: holat katalogi faqat root uchun.
            'install -d -m 0700 "$STATE_DIR"', 'chmod 0700 "$STATE_DIR"', "https://*) ;;",
            "wget -nv -O- $BASE/gate/install.sh | sudo sh -s -- KOD",
            # Kirish nuqtasi kompyuteri uxlamasin.
            "systemctl mask $SLEEP_TARGETS", "sleep.target", "suspend.target", "hibernate.target", "hybrid-sleep.target",
        ):
            self.assertIn(needle, text)
        # Summa tekshiruvi agent o'rnatilishidan OLDIN bo'lishi shart (fail closed).
        self.assertLess(text.index("sha256sum -c"), text.index('install -m 0755 "$TMP/parvoz_gate.py"'))

    def test_install_script_unit(self):
        text = INSTALL_SH.read_text(encoding="utf-8")
        start = text.index("cat > \"$UNIT\" <<'EOF'\n") + len("cat > \"$UNIT\" <<'EOF'\n")
        unit = text[start:text.index("\nEOF\n", start)].splitlines()
        for line in (
            "After=network.target", "StartLimitIntervalSec=0",
            "ExecStart=/usr/bin/python3 /opt/parvoz-gate/parvoz_gate.py run", "Restart=always", "RestartSec=3",
            "User=root", "Nice=-5", "StateDirectory=parvoz-gate", "StateDirectoryMode=0700", "UMask=0077",
            "CapabilityBoundingSet=", "NoNewPrivileges=yes",
            "ProtectSystem=strict", "ProtectHome=yes", "PrivateTmp=yes", "ProtectKernelTunables=yes",
            "ProtectKernelModules=yes", "ProtectControlGroups=yes", "RestrictSUIDSGID=yes", "RestrictRealtime=yes",
            "RestrictNamespaces=yes", "LockPersonality=yes", "RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK",
            "WantedBy=multi-user.target",
        ):
            self.assertIn(line, unit)
        joined = "\n".join(unit)
        # /dev/input ni yopadiganlar (o'qigichlar ishlamay qoladi) va tarmoqni kutish (tegishlar kechikadi) — yo'q.
        for forbidden in ("PrivateDevices", "DevicePolicy", "DeviceAllow", "ProtectClock", "network-online"):
            self.assertNotIn(forbidden, joined)

    @unittest.skipIf(hasattr(os, "geteuid") and os.geteuid() == 0, "root sifatida haqiqiy o'rnatish boshlanadi")
    def test_install_script_refuses_without_root(self):
        env = {**os.environ, "PARVOZ_GATE_BASE": closed_port_url()}
        result = subprocess.run(["sh", str(INSTALL_SH), "ABCD-EFGH"], stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                universal_newlines=True, env=env, timeout=30, check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("sudo", result.stderr)

    def test_install_script_refuses_plain_http_server(self):
        env = {**os.environ, "PARVOZ_GATE_BASE": "http://farzandimedu.uz"}
        result = subprocess.run(["sh", str(INSTALL_SH), "ABCD-EFGH"], stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                universal_newlines=True, env=env, timeout=30, check=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("https", result.stderr)

    def test_install_page(self):
        text = (GATE_DIR / "index.html").read_text(encoding="utf-8")
        for needle in ('<html lang="uz">', "Parvoz Gate", "Ubuntu 24.04 LTS", "Lubuntu 24.04", "Debian 12", "Raspberry Pi 4",
                       "Restore on AC Power Loss", "Hozirgi tizim buzilmaydi", "«Kirish nuqtasi»", "«Kirish nuqtalari»",
                       "«Qurilma qo'shish»", "wget -nv -O- https://farzandimedu.uz/gate/install.sh | sudo sh -s -- KOD",
                       "«Onlayn»", "sudo parvoz-gate status", "journalctl -u parvoz-gate -f",
                       "wget -nv -O- https://farzandimedu.uz/gate/install.sh | sudo sh</code>",
                       '<link rel="canonical" href="https://farzandimedu.uz/gate/">'):
            self.assertIn(needle, text)
        refs = _Refs()
        refs.feed(text)
        broken = []
        for tag, attr, value, rel in refs.refs:
            parsed = urlparse(value)
            if attr == "src" or (tag == "link" and rel != "canonical"):  # sahifa yuklaydigan resurslar
                self.assertFalse(parsed.scheme or parsed.netloc, f"tashqi resurs: {value}")
            internal = parsed.scheme in ("", "https") and parsed.netloc in ("", "farzandimedu.uz")
            if internal and not resolve_public(parsed.path or "/"):
                broken.append(value)
        self.assertEqual(broken, [])


if __name__ == "__main__":
    unittest.main()
