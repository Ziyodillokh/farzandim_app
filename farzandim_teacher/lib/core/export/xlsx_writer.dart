// Eng kichik `.xlsx` yozuvchi (Office Open XML, bitta varaq): matn — ichki satr (`inlineStr`), son — raqamli katakcha,
// tanlangan qatorlar — qalin. Formula, sana formati va bir necha varaq yo'q — hisobot eksportiga shu yetarli. Fayl —
// zip ichidagi bir nechta XML qism; Excel, Google Sheets, LibreOffice va «Fayllar» ko'rish oynasi ochadi.

import 'package:archive/archive.dart';
import 'package:flutter/foundation.dart';

/// `.xlsx` MIME turi (ulashish oynasi uchun).
const String xlsxMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/// Varaq: qatorlar (katakcha — `String`, `num` yoki `null`), qalin qatorlar (0 dan) va ustun kengliklari (belgida).
@immutable
final class XlsxSheet {
  const XlsxSheet({required this.name, required this.rows, this.boldRows = const {}, this.columnWidths = const []});

  final String name;
  final List<List<Object?>> rows;
  final Set<int> boldRows;
  final List<double> columnWidths;
}

/// Varaqni `.xlsx` baytlariga aylantiradi.
Uint8List encodeXlsx(XlsxSheet sheet) {
  final archive = Archive()
    ..addFile(ArchiveFile.string('[Content_Types].xml', _contentTypes))
    ..addFile(ArchiveFile.string('_rels/.rels', _rootRels))
    ..addFile(ArchiveFile.string('xl/workbook.xml', _workbook(_sheetName(sheet.name))))
    ..addFile(ArchiveFile.string('xl/_rels/workbook.xml.rels', _workbookRels))
    ..addFile(ArchiveFile.string('xl/styles.xml', _styles))
    ..addFile(ArchiveFile.string('xl/worksheets/sheet1.xml', _worksheet(sheet)));
  return ZipEncoder().encodeBytes(archive);
}

/// 0 → «A», 25 → «Z», 26 → «AA».
String xlsxColumn(int index) {
  var n = index + 1;
  final letters = StringBuffer();
  while (n > 0) {
    final rem = (n - 1) % 26;
    letters.write(String.fromCharCode(65 + rem));
    n = (n - 1) ~/ 26;
  }
  return letters.toString().split('').reversed.join();
}

const _xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const _mainNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const _relNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const _pkgRelNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
const _ooxml = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

final String _contentTypes = [
  '$_xmlHead<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
  '<Default Extension="xml" ContentType="application/xml"/>',
  '<Override PartName="/xl/workbook.xml" ContentType="$_ooxml.sheet.main+xml"/>',
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="$_ooxml.worksheet+xml"/>',
  '<Override PartName="/xl/styles.xml" ContentType="$_ooxml.styles+xml"/>',
  '</Types>',
].join();

final String _rootRels = [
  '$_xmlHead<Relationships xmlns="$_pkgRelNs">',
  '<Relationship Id="rId1" Type="$_relNs/officeDocument" Target="xl/workbook.xml"/>',
  '</Relationships>',
].join();

final String _workbookRels = [
  '$_xmlHead<Relationships xmlns="$_pkgRelNs">',
  '<Relationship Id="rId1" Type="$_relNs/worksheet" Target="worksheets/sheet1.xml"/>',
  '<Relationship Id="rId2" Type="$_relNs/styles" Target="styles.xml"/>',
  '</Relationships>',
].join();

/// 0 — oddiy, 1 — qalin.
final String _styles = [
  '$_xmlHead<styleSheet xmlns="$_mainNs">',
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>',
  '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>',
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>',
  '</fills>',
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>',
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
  '</styleSheet>',
].join();

String _workbook(String sheetName) => [
  '$_xmlHead<workbook xmlns="$_mainNs" xmlns:r="$_relNs">',
  '<sheets><sheet name="${_escape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>',
  '</workbook>',
].join();

String _worksheet(XlsxSheet sheet) {
  final xml = StringBuffer('$_xmlHead<worksheet xmlns="$_mainNs">');
  if (sheet.columnWidths.isNotEmpty) {
    xml.write('<cols>');
    for (final (index, width) in sheet.columnWidths.indexed) {
      xml.write('<col min="${index + 1}" max="${index + 1}" width="$width" customWidth="1"/>');
    }
    xml.write('</cols>');
  }
  xml.write('<sheetData>');
  for (final (index, row) in sheet.rows.indexed) {
    final number = index + 1;
    final style = sheet.boldRows.contains(index) ? ' s="1"' : '';
    xml.write('<row r="$number">');
    for (final (column, value) in row.indexed) {
      final ref = '${xlsxColumn(column)}$number';
      if (value is num && value.isFinite) {
        xml.write('<c r="$ref"$style><v>$value</v></c>');
      } else if (value != null && value is! num) {
        xml.write('<c r="$ref" t="inlineStr"$style><is><t xml:space="preserve">${_escape('$value')}</t></is></c>');
      }
    }
    xml.write('</row>');
  }
  xml.write('</sheetData></worksheet>');
  return xml.toString();
}

/// Excel varaq nomi: ko'pi bilan 31 belgi, `[]:*?/\` siz.
String _sheetName(String name) {
  final clean = name.replaceAll(RegExp(r'[\[\]:*?/\\]'), ' ').trim();
  final safe = clean.isEmpty ? 'Varaq' : clean;
  return safe.length > 31 ? safe.substring(0, 31) : safe;
}

/// XML belgilari va XML 1.0 da taqiqlangan boshqaruv belgilari.
String _escape(String text) {
  final out = StringBuffer();
  for (final rune in text.runes) {
    final allowed =
        rune == 0x9 ||
        rune == 0xA ||
        rune == 0xD ||
        (rune >= 0x20 && rune <= 0xD7FF) ||
        (rune >= 0xE000 && rune <= 0xFFFD) ||
        rune >= 0x10000;
    if (!allowed) continue;
    out.write(switch (rune) {
      0x26 => '&amp;',
      0x3C => '&lt;',
      0x3E => '&gt;',
      0x22 => '&quot;',
      0x27 => '&apos;',
      _ => String.fromCharCode(rune),
    });
  }
  return out.toString();
}
