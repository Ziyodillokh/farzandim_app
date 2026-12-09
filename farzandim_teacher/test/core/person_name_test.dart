import 'package:farzandim_teacher/core/text/person_name.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('givenName', () {
    test("F.I.Sh. tartibida ikkinchi so'z — ism", () {
      expect(givenName('Rahimova Nigora'), 'Nigora');
      expect(givenName('Karimov Akmal Botirovich'), 'Akmal');
      expect(givenName("Yusupov Bekzod Anvar o'g'li"), 'Bekzod');
    });

    test("ism oldin yozilgan bo'lsa familiya qo'shimchasidan taniladi", () {
      expect(givenName('Nigora Rahimova'), 'Nigora');
      expect(givenName('Jasur Ergashev'), 'Jasur');
      expect(givenName('Dilnoza Karimova'), 'Dilnoza');
      expect(givenName('Otabek Aliyev'), 'Otabek');
    });

    test("qo'shimchasiz familiyada F.I.Sh. tartibi saqlanadi", () {
      expect(givenName('Tursunboy Ahmad'), 'Ahmad');
    });

    test('-iddin bilan tugaydigan ismlar familiya deb olinmaydi', () {
      expect(givenName('Nuriddin Saidov'), 'Nuriddin');
      expect(givenName('Saidov Nuriddin'), 'Nuriddin');
    });

    test('qisqa «Eva» kabi ism familiya deb olinmaydi', () {
      expect(givenName('Eva Karimova'), 'Eva');
    });

    test("bitta so'z, bo'sh va ortiqcha bo'shliqlar", () {
      expect(givenName('Nigora'), 'Nigora');
      expect(givenName(''), '');
      expect(givenName('   '), '');
      expect(givenName('  Rahimova   Nigora  '), 'Nigora');
    });

    test('katta-kichik harfga qaramaydi', () {
      expect(givenName('NIGORA RAHIMOVA'), 'NIGORA');
    });
  });
}
