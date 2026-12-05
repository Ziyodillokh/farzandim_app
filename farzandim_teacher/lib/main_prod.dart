import 'package:farzandim_teacher/app/bootstrap.dart';
import 'package:farzandim_teacher/core/env/app_env.dart';

/// `flutter build appbundle --flavor prod -t lib/main_prod.dart`
void main() => bootstrap(AppEnv.prod());
