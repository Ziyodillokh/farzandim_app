// Eng kichik `.xlsx` yozuvchi: zip ichidagi majburiy qismlar, katakcha turlari (matn — `inlineStr`, son — `<v>`,
// `null` / NaN — yozilmaydi), XML belgilari va taqiqlangan boshqaruv belgilari, qalin qator, ustun kengligi, varaq nomi.

import 'dart:convert';

import 'package:archive/archive.dart';
import 'package:farzandim_teacher/core/export/xlsx_writer.dart';
import 'package:flutter_test/flutter_test.dart';

String _part(Archive archive, String name) => utf8.decode(archive.findFile(name)!.content);

void main() {
  test('ustun harflari: A, Z, AA, AB, ZZ, AAA', () {
    expect(xlsxColumn(0), 'A');
    expect(xlsxColumn(25), 'Z');
    expect(xlsxColumn(26), 'AA');
    expect(xlsxColumn(27), 'AB');
    expect(xlsxColumn(701), 'ZZ');
    expect(xlsxColumn(702), 'AAA');
  });

  test("zip — Office Open XML qismlari, varaq va uslublar bog'langan", () {
    final archive = ZipDecoder().decodeBytes(
      encodeXlsx(
        const XlsxSheet(
          name: 'Hisobot',
          rows: [
            ['a'],
          ],
        ),
      ),
    );
    expect(archive.files.map((file) => file.name).toSet(), {
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/worksheets/sheet1.xml',
    });
    expect(_part(archive, '[Content_Types].xml'), contains('PartName="/xl/worksheets/sheet1.xml"'));
    expect(_part(archive, '_rels/.rels'), contains('Target="xl/workbook.xml"'));
    expect(_part(archive, 'xl/_rels/workbook.xml.rels'), contains('Target="worksheets/sheet1.xml"'));
    expect(_part(archive, 'xl/workbook.xml'), contains('<sheet name="Hisobot" sheetId="1" r:id="rId1"/>'));
    expect(_part(archive, 'xl/styles.xml'), contains('<cellXfs count="2">'));
  });

  test("katakchalar: matn, son, bo'sh; qalin qator va ustun kengligi", () {
    final archive = ZipDecoder().decodeBytes(
      encodeXlsx(
        const XlsxSheet(
          name: 'Varaq',
          rows: [
            ['Sarlavha'],
            ['Davomat', 94.3, null, double.nan, 12],
            [],
          ],
          boldRows: {0},
          columnWidths: [30, 12],
        ),
      ),
    );
    final sheet = _part(archive, 'xl/worksheets/sheet1.xml');
    expect(sheet, contains('<col min="1" max="1" width="30.0" customWidth="1"/>'));
    expect(sheet, contains('<col min="2" max="2" width="12.0" customWidth="1"/>'));
    expect(sheet, contains('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Sarlavha</t></is></c>'));
    expect(sheet, contains('<c r="A2" t="inlineStr"><is><t xml:space="preserve">Davomat</t></is></c>'));
    expect(sheet, contains('<c r="B2"><v>94.3</v></c>'));
    expect(sheet, contains('<c r="E2"><v>12</v></c>'));
    expect(sheet, isNot(contains('r="C2"')), reason: "null — katakcha yo'q");
    expect(sheet, isNot(contains('r="D2"')), reason: 'NaN — Excel ochmaydi, yozilmaydi');
    expect(sheet, contains('<row r="3"></row>'));
  });

  test('XML belgilari qochiriladi, taqiqlangan boshqaruv belgilari tashlanadi, Unicode saqlanadi', () {
    final archive = ZipDecoder().decodeBytes(
      encodeXlsx(
        const XlsxSheet(
          name: 'X',
          rows: [
            ['<b> & "q" \'s\'\u0001\u0008 — 9-A · O‘zbek 😀'],
          ],
        ),
      ),
    );
    final sheet = _part(archive, 'xl/worksheets/sheet1.xml');
    expect(sheet, contains('&lt;b&gt; &amp; &quot;q&quot; &apos;s&apos; — 9-A · O‘zbek 😀'));
    expect(sheet, isNot(contains('\u0001')));
    expect(sheet, isNot(contains('\u0008')));
  });

  test("varaq nomi: taqiqlangan belgilarsiz, bo'sh emas, ko'pi bilan 31 belgi", () {
    String nameOf(String name) {
      final archive = ZipDecoder().decodeBytes(encodeXlsx(XlsxSheet(name: name, rows: const [])));
      return RegExp('<sheet name="([^"]*)"').firstMatch(_part(archive, 'xl/workbook.xml'))!.group(1)!;
    }

    expect(nameOf('Hisobot: [1/2]'), 'Hisobot   1 2');
    expect(nameOf('  *?  '), 'Varaq');
    expect(nameOf('A' * 40), 'A' * 31);
    expect(nameOf('Ota & ona'), 'Ota &amp; ona');
  });

  test('MIME turi — xlsx', () {
    expect(xlsxMimeType, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });
}
