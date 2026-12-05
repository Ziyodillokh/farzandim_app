// Ilova muhiti: flavor va server manzili. dev — `--dart-define=API_BASE_URL=...` bilan lokal backend'ga ulanadi
// (masalan Android emulyatorda `http://10.0.2.2:3910/api`); prod — faqat ishlab turgan server.

enum AppFlavor { dev, prod }

final class AppEnv {
  const AppEnv({required this.flavor, required this.apiBaseUrl});

  factory AppEnv.dev() => const AppEnv(
    flavor: AppFlavor.dev,
    apiBaseUrl: String.fromEnvironment('API_BASE_URL', defaultValue: productionApi),
  );

  factory AppEnv.prod() => const AppEnv(flavor: AppFlavor.prod, apiBaseUrl: productionApi);

  static const productionApi = 'https://farzandimedu.uz/api';

  final AppFlavor flavor;
  final String apiBaseUrl;

  bool get isDev => flavor == AppFlavor.dev;
}
