// Ulanish kodi (TZ U01): skanerlangan QR yoki qo'lda kiritilgan matn → tekis 10 belgili kod. Qoida backend
// `activation-code.ts` (`normalizeActivationCode`) bilan bir xil: Crockford base32, katta harf, bo'sh joy va chiziqchasiz,
// O→0, I/L→1. QR — faqat ilovaning o'z havolasi (`parvozustoz://activate?code=…`); boshqa QR (sayt, boshqa ilova) kod emas.

import 'dart:math' as math;

import 'package:flutter/services.dart';

const activationCodeLength = 10;
const _alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const _qrScheme = 'parvozustoz';
const _qrHost = 'activate';

/// Kod yaroqli bo'lsa — tekis shakl, aks holda `null`.
String? parseActivationCode(String input) {
  var raw = input.trim();
  if (raw.contains('://')) {
    final uri = Uri.tryParse(raw);
    if (uri == null || uri.scheme != _qrScheme || uri.host != _qrHost) return null;
    raw = uri.queryParameters['code'] ?? '';
  }
  final code = raw.toUpperCase().replaceAll(RegExp(r'[\s-]'), '').replaceAll('O', '0').replaceAll(RegExp('[IL]'), '1');
  if (code.length != activationCodeLength || code.split('').any((ch) => !_alphabet.contains(ch))) return null;
  return code;
}

/// Qog'ozdagidek: `ABCD-EFG-HJK`.
String formatActivationCode(String code) => '${code.substring(0, 4)}-${code.substring(4, 7)}-${code.substring(7)}';

/// Qisman yoki havoladan kelgan matn — qog'ozdagidek guruhlar (`ABCD-EFG-HJK`), ko'pi 10 belgi. Yaroqlilikni
/// tekshirmaydi (bu — `parseActivationCode`), faqat ko'rinish.
String groupActivationCode(String input) => _group(_typedChars(input));

/// Kod maydoni yozish paytida: katta harf, faqat harf va raqam, O→0, I/L→1, ko'pi 10 belgi, chiziqchalar o'zi qo'yiladi —
/// xodim varaqdagi kod bilan bir qarashda solishtiradi.
class ActivationCodeInputFormatter extends TextInputFormatter {
  const ActivationCodeInputFormatter();

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    final text = newValue.text;
    final end = newValue.selection.isValid ? math.min(newValue.selection.end, text.length) : text.length;
    var chars = _typedChars(text, limit: false);
    var caret = _typedChars(text.substring(0, end), limit: false).length;
    // Faqat chiziqcha o'chirildi — undan oldingi belgi o'chadi, aks holda «o'chirish» tugmasi hech narsa qilmaydi.
    final dashDeleted = text.length < oldValue.text.length && chars == _typedChars(oldValue.text, limit: false);
    if (dashDeleted && caret > 0) {
      chars = chars.substring(0, caret - 1) + chars.substring(caret);
      caret--;
    }
    if (chars.length > activationCodeLength) chars = chars.substring(0, activationCodeLength);
    caret = math.min(caret, chars.length);
    return TextEditingValue(
      text: _group(chars),
      selection: TextSelection.collapsed(offset: caret + (caret > 4 ? 1 : 0) + (caret > 7 ? 1 : 0)),
    );
  }
}

String _typedChars(String input, {bool limit = true}) {
  final chars = input
      .toUpperCase()
      .replaceAll(RegExp('[^0-9A-Z]'), '')
      .replaceAll('O', '0')
      .replaceAll(RegExp('[IL]'), '1');
  return limit && chars.length > activationCodeLength ? chars.substring(0, activationCodeLength) : chars;
}

String _group(String chars) => [
  chars.substring(0, math.min(4, chars.length)),
  if (chars.length > 4) chars.substring(4, math.min(7, chars.length)),
  if (chars.length > 7) chars.substring(7),
].join('-');
