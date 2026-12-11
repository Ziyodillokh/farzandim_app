import 'package:farzandim_teacher/features/connect/activation_code.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('parseActivationCode', () {
    test('QR havolasidan kod olinadi (backend `activation-code.ts` QR_PREFIX)', () {
      expect(parseActivationCode('parvozustoz://activate?code=ABCDEFGHJK'), 'ABCDEFGHJK');
      expect(parseActivationCode('  parvozustoz://activate?code=abcd-efg-hjk \n'), 'ABCDEFGHJK');
    });

    test("qog'ozdagi ko'rinish va kichik harf, O→0, I/L→1 (backend `normalizeActivationCode` bilan bir xil)", () {
      expect(parseActivationCode('ABCD-EFG-HJK'), 'ABCDEFGHJK');
      expect(parseActivationCode('abcd efg hjk'), 'ABCDEFGHJK');
      expect(parseActivationCode('OOOO-ILL-123'), '0000111123');
    });

    test('boshqa QR (sayt, boshqa ilova havolasi, kodsiz havola) — ulanish kodi emas', () {
      expect(parseActivationCode('https://farzandimedu.uz/?code=ABCDEFGHJK'), isNull);
      expect(parseActivationCode('parvozustoz://activate'), isNull);
      expect(parseActivationCode('parvozparent://link?code=ABCDEFGHJK'), isNull);
      expect(parseActivationCode('Salom dunyo'), isNull);
    });

    test("uzunligi yoki belgisi noto'g'ri — null", () {
      expect(parseActivationCode(''), isNull);
      expect(parseActivationCode('ABCD-EFG-HJ'), isNull);
      expect(parseActivationCode('ABCD-EFG-HJKX'), isNull);
      expect(parseActivationCode('ABCD-EFG-HJU'), isNull);
    });
  });

  test("formatActivationCode — qog'ozdagidek ABCD-EFG-HJK", () {
    expect(formatActivationCode('ABCDEFGHJK'), 'ABCD-EFG-HJK');
  });

  test("groupActivationCode — havola yoki qisman kod qog'ozdagidek guruhlanadi", () {
    expect(groupActivationCode('abcdefghjk'), 'ABCD-EFG-HJK');
    expect(groupActivationCode('ABCD-EFG-HJK'), 'ABCD-EFG-HJK');
    expect(groupActivationCode('abcd'), 'ABCD');
    expect(groupActivationCode('abcde'), 'ABCD-E');
    expect(groupActivationCode('qolda'), 'Q01D-A');
    expect(groupActivationCode(''), '');
  });

  group('ActivationCodeInputFormatter (yozish paytida)', () {
    const formatter = ActivationCodeInputFormatter();
    TextEditingValue typed(String text, [int? caret]) => TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: caret ?? text.length),
    );
    TextEditingValue apply(TextEditingValue before, TextEditingValue after) =>
        formatter.formatEditUpdate(before, after);

    test("harf yozilganda — katta harf, chiziqcha o'zi qo'yiladi, kursor oxirida", () {
      final result = apply(typed('ABCD'), typed('ABCDe'));
      expect(result.text, 'ABCD-E');
      expect(result.selection.baseOffset, 6);
    });

    test("O→0, I/L→1, bo'sh joy va boshqa belgilar tashlanadi, ko'pi 10 belgi", () {
      expect(apply(typed(''), typed('oil 12_3')).text, '0111-23');
      expect(apply(typed(''), typed('ABCDEFGHJKMN')).text, 'ABCD-EFG-HJK');
    });

    test("chiziqchani o'chirish undan oldingi belgini o'chiradi", () {
      final result = apply(typed('ABCD-E'), typed('ABCDE', 4));
      expect(result.text, 'ABCE');
      expect(result.selection.baseOffset, 3);
    });

    test("o'rtadagi tahrir — kursor shu belgidan keyin qoladi", () {
      final result = apply(typed('ABCD-EFG'), typed('AXBCD-EFG', 2));
      expect(result.text, 'AXBC-DEF-G');
      expect(result.selection.baseOffset, 2);
    });
  });
}
