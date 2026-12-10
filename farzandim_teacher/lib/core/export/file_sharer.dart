// Ilovada yasalgan faylni tizimning «Ulashish» oynasiga beradi (share_plus): Telegram, pochta, «Fayllar»ga saqlash.
// Fayl nomi `fileNameOverrides` orqali (XFile.fromData dagi `name` ko'p platformada e'tiborsiz). iPad'da oyna bosilgan
// tugmaga bog'lanadi ([origin]). Testlarda provayder almashtiriladi — platforma kanaliga chiqilmaydi.

import 'dart:typed_data';
import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

class FileSharer {
  const FileSharer();

  /// Foydalanuvchi oynani yopsa ham xato emas; platforma xatosi — chaqiruvchiga (ekranda izoh).
  Future<void> share(Uint8List bytes, {required String fileName, required String mimeType, Rect? origin}) async {
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile.fromData(bytes, mimeType: mimeType)],
        fileNameOverrides: [fileName],
        sharePositionOrigin: origin,
      ),
    );
  }
}

final fileSharerProvider = Provider<FileSharer>((ref) => const FileSharer());
