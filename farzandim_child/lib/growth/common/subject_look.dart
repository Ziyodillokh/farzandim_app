// Fanlarning v5 ko'rinishi: ikki rangli ikon va plita rangi (kanvas bilan bir xil).

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/design/design.dart';
import 'package:farzandim_child/features/learning/domain/subject.dart';

extension SubjectLook on Subject {
  GIconData get gIcon => switch (this) {
    Subject.math => GIcons.mathOperations,
    Subject.native => GIcons.textAa,
    Subject.english => GIcons.globeHemisphereWest,
    Subject.russian => GIcons.translate,
    Subject.history => GIcons.scroll,
    Subject.biology => GIcons.plant,
    Subject.geography => GIcons.mapTrifold,
    Subject.physics => GIcons.atom,
    Subject.chemistry => GIcons.flask,
    Subject.informatics => GIcons.cpu,
  };

  GHue get gHue => switch (this) {
    Subject.math => GHue.blue,
    Subject.native => GHue.green,
    Subject.english => GHue.orange,
    Subject.russian => GHue.rose,
    Subject.history => GHue.gold,
    Subject.biology => GHue.teal,
    Subject.geography => GHue.sky,
    Subject.physics => GHue.blue,
    Subject.chemistry => GHue.rose,
    Subject.informatics => GHue.slate,
  };

  /// Fan nomi joriy tilda.
  String get label => labelKey.tr();
}

/// Fanning plitasi (o'lcham kanvasdagidek: ro'yxatda 40, ko'rsatkichda 34).
GTile subjectTile(Subject subject, {double size = 40}) =>
    GTile(icon: subject.gIcon, hue: subject.gHue, size: size);
