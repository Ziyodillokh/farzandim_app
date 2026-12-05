import 'package:farzandim_teacher/app/bootstrap.dart';
import 'package:farzandim_teacher/core/env/app_env.dart';

/// `flutter run --flavor dev -t lib/main_dev.dart [--dart-define=API_BASE_URL=http://10.0.2.2:3910/api]`
void main() => bootstrap(AppEnv.dev());
