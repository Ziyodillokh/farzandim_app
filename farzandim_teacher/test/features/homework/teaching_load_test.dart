import 'package:farzandim_teacher/features/homework/domain/teaching_load.dart';
import 'package:flutter_test/flutter_test.dart';

TeachingClass _class(String id, List<String> subjects, {bool anySubject = false, int grade = 7}) => TeachingClass(
  classId: id,
  className: id,
  grade: grade,
  subjects: subjects,
  homeroom: false,
  anySubject: anySubject,
);

void main() {
  group('subjectOptions', () {
    test('no class selected — no subject', () {
      expect(subjectOptions(const []), isEmpty);
    });

    test('one class — its own subjects in catalog order', () {
      expect(
        subjectOptions([
          _class('7-A', ['PHYSICS', 'MATH']),
        ]),
        ['MATH', 'PHYSICS'],
      );
    });

    test('several classes — only subjects allowed in every one', () {
      final options = subjectOptions([
        _class('7-A', ['MATH', 'PHYSICS']),
        _class('7-B', ['PHYSICS', 'CHEMISTRY']),
      ]);

      expect(options, ['PHYSICS']);
    });

    test('any-subject class — own subjects first, then the rest of the catalog, no duplicates', () {
      final options = subjectOptions([
        _class('5-A', ['ENGLISH'], anySubject: true),
      ]);

      expect(options.first, 'ENGLISH');
      expect(options.toSet().length, options.length);
      expect(options.toSet(), schoolSubjectKeys.toSet());
    });

    test('an any-subject class does not widen a limited class', () {
      final options = subjectOptions([
        _class('5-A', [], anySubject: true),
        _class('7-A', ['MATH']),
      ]);

      expect(options, ['MATH']);
    });
  });
}
