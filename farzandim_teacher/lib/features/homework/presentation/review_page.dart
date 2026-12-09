// Ishni tekshirish (TZ U22, U23, dizayn E14 / E14b): daftar rasmi katta, «Qabul» — 1 bosish va keyingi tekshirilmagan
// ish o'zi ochiladi; «Qaytarish» — sabab majburiy (o'quvchiga ko'rinadi). O'quvchi shu orada qayta yuborgan bo'lsa
// (409) — varaq qayta yuklanadi va yangi rasmlar ochiladi. Allaqachon baholangan ishni qayta baholash mumkin (server
// ruxsat beradi). Rasmlar — server bergan vaqtinchalik imzolangan havola, qurilmada saqlanmaydi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/core/platform/secure_screen.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/application/submission_sheet_controller.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Izoh sabab bilan birga yuboriladi (eng uzun sabab + «. ») — server chegarasi [reviewNoteMax] dan oshmasin.
const _commentMax = 400;

class ReviewPage extends ConsumerStatefulWidget {
  const ReviewPage({required this.assignmentId, this.studentId, super.key});

  final String assignmentId;

  /// Ochiladigan o'quvchi; `null` — birinchi tekshirilmagan ish.
  final String? studentId;

  @override
  ConsumerState<ReviewPage> createState() => _ReviewPageState();
}

class _ReviewPageState extends ConsumerState<ReviewPage> {
  String? _current;

  /// Shu ochilishda baholanganlar — yuqoridagi «3 / 12» va chiziqcha shu ro'yxat bo'yicha.
  final Set<String> _reviewed = {};
  bool _busy = false;

  /// Baholash xatosi — ish ustida ko'rinadi (SnackBar pastdagi «Qabul» / «Qaytarish» ni yopib qo'yardi).
  String? _notice;

  // O'quvchi ishi skrinshot / ekran yozuviga tushmasin (E14) — faqat shu ekran ochiq turganda.
  @override
  void initState() {
    super.initState();
    SecureScreen.acquire();
  }

  @override
  void dispose() {
    SecureScreen.release();
    super.dispose();
  }

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.submissions(widget.assignmentId));

  Future<void> _decide(StudentWork work, ReviewDecision decision) async {
    if (_busy) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _notice = null;
    });
    try {
      final next = await ref
          .read(submissionSheetProvider(widget.assignmentId).notifier)
          .review(work.studentId, decision);
      if (!mounted) return;
      _reviewed.add(work.studentId);
      if (next == null) {
        messenger.showSnackBar(const SnackBar(content: Text('Barcha ishlar tekshirildi')));
        _close();
        return;
      }
      setState(() => _current = next.studentId);
    } on ApiFailure catch (failure) {
      if (!mounted) return;
      setState(
        () => _notice = isResubmitted(failure)
            ? "O'quvchi ishni qayta yubordi — yangi rasmlar ochildi, qayta ko'rib chiqing."
            : homeworkFailureText(failure),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _return(StudentWork work, String progress) async {
    final note = await showGSheet<String>(
      context,
      builder: (_) => _ReturnSheet(name: work.name, progress: progress),
    );
    if (note == null || !mounted) return;
    await _decide(work, ReviewDecision.returned(note));
  }

  @override
  Widget build(BuildContext context) {
    final sheet = ref.watch(submissionSheetProvider(widget.assignmentId));
    final close = GIconButton(key: const Key('review.close'), icon: GIcons.x, label: 'Yopish', onPressed: _close);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: switch (sheet) {
        // Qayta yuklanayotgan yoki yuklanmagan (eski ma'lumot) varaqda baholanmaydi — rasmlar eskirgan bo'lishi mumkin.
        AsyncValue(valueOrNull: final value?) => _work(
          value,
          close,
          reloading: sheet.isLoading,
          failed: sheet.hasError,
        ),
        AsyncError(:final error) when !sheet.isLoading => GScreen(
          top: GTopBar(title: 'Tekshirish', leading: close),
          children: [
            GNote(
              key: const Key('review.error'),
              kind: GNoteKind.warn,
              text: error is ApiFailure ? failureText(error) : "Ishni yuklab bo'lmadi.",
            ),
            GButton(
              label: 'Qayta urinish',
              kind: GButtonKind.ghost,
              onPressed: () => ref.invalidate(submissionSheetProvider(widget.assignmentId)),
            ),
          ],
        ),
        _ => GScreen(
          top: GTopBar(title: 'Tekshirish', leading: close),
          children: const [
            Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            ),
          ],
        ),
      },
    );
  }

  void _reload() => ref.invalidate(submissionSheetProvider(widget.assignmentId));

  Widget _work(SubmissionSheet sheet, Widget close, {required bool reloading, required bool failed}) {
    final stale = reloading || failed;
    final currentId = _current ?? widget.studentId ?? sheet.nextToReview()?.studentId;
    final work = sheet.students.where((s) => s.studentId == currentId && s.submission != null).firstOrNull;
    final submission = work?.submission;
    if (work == null || submission == null) {
      return GScreen(
        top: GTopBar(title: sheet.title ?? 'Tekshirish', leading: close),
        children: [
          const GNote(key: Key('review.nothing'), kind: GNoteKind.ok, text: 'Tekshiriladigan ish qolmadi.'),
          GButton(label: "Ro'yxatga qaytish", kind: GButtonKind.ghost, onPressed: _close),
        ],
      );
    }
    final queue = sheet.students
        .where(
          (s) =>
              s.submission != null &&
              (s.submission!.awaitsReview || _reviewed.contains(s.studentId) || s.studentId == work.studentId),
        )
        .toList();
    // Nechanchi ish — shu ochilishda baholanganlar soni bo'yicha (ro'yxat tartibi emas): hisob orqaga ketmaydi.
    final position = _reviewed.where((id) => id != work.studentId).length + 1;
    final progress = '$position / ${queue.length}';
    final locked = _busy || stale;
    final subtitle = [if (sheet.title != null) sheet.title!, progress].join(' · ');
    return GScreen.fill(
      top: GTopBar(title: work.name, subtitle: subtitle, leading: close),
      dock: sheet.canReview
          ? GDockRow(
              children: [
                GButton(
                  key: const Key('review.return'),
                  label: 'Qaytarish',
                  kind: GButtonKind.ghost,
                  icon: GIcons.arrowCounterClockwise,
                  onPressed: locked ? null : () => _return(work, progress),
                ),
                GButton(
                  key: const Key('review.accept'),
                  label: 'Qabul',
                  icon: GIcons.checkCircle,
                  loading: _busy,
                  onPressed: locked ? null : () => _decide(work, ReviewDecision.accept()),
                ),
              ],
            )
          : null,
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _Progress(count: queue.length, done: position),
          const SizedBox(height: 12),
          if (_notice case final notice?) ...[
            GNote(key: const Key('review.notice'), kind: GNoteKind.warn, text: notice),
            const SizedBox(height: 12),
          ],
          if (stale && !_busy) ...[
            _StaleBanner(loading: reloading, onReload: _reload),
            const SizedBox(height: 12),
          ],
          if (!submission.awaitsReview) ...[
            _Verdict(submission: submission),
            const SizedBox(height: 12),
          ],
          Expanded(
            // Qayta yuborilgan ish (yangi submittedAt) — sahifalar boshidan.
            child: _PhotoPager(
              key: ValueKey('${submission.id}@${submission.submittedAt.toIso8601String()}'),
              photos: submission.photos,
              onRetry: _reload,
            ),
          ),
          if (submission.comment case final comment? when comment.trim().isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              "O'quvchi izohi: $comment",
              key: const Key('review.comment'),
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: GText.caption,
            ),
          ],
          if (!sheet.canReview) ...[
            const SizedBox(height: 12),
            const GNote(text: 'Ishlarni faqat topshiriq muallifi tekshiradi.'),
          ],
        ],
      ),
    );
  }
}

/// Varaq yangilanmoqda yoki yangilanmadi (masalan, 409 dan keyin aloqa uzildi): eski rasmlar bilan baholab bo'lmaydi.
class _StaleBanner extends StatelessWidget {
  const _StaleBanner({required this.loading, required this.onReload});

  final bool loading;
  final VoidCallback onReload;

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('review.stale'),
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      GNote(
        kind: GNoteKind.warn,
        text: loading ? 'Ish yangilanmoqda…' : "Ishning yangi holatini yuklab bo'lmadi — qayta yuklang.",
      ),
      if (!loading) ...[
        const SizedBox(height: 8),
        GButton(
          key: const Key('review.reload'),
          label: 'Qayta yuklash',
          kind: GButtonKind.ghost,
          size: GButtonSize.md,
          onPressed: onReload,
        ),
      ],
    ],
  );
}

/// Yuqoridagi chiziqchalar (dizayn `.story`): shu ochilishdagi navbat bo'yicha qayerdasiz.
class _Progress extends StatelessWidget {
  const _Progress({required this.count, required this.done});

  final int count;
  final int done;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Row(
      children: [
        for (var i = 0; i < count; i++) ...[
          if (i > 0) const SizedBox(width: 4),
          Expanded(
            child: Container(
              height: 3,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(2),
                color: i < done ? GColors.text : const Color(0x33FFFFFF),
              ),
            ),
          ),
        ],
      ],
    ),
  );
}

/// Allaqachon baholangan ish: holat va qaytarish sababi.
class _Verdict extends StatelessWidget {
  const _Verdict({required this.submission});

  final Submission submission;

  @override
  Widget build(BuildContext context) {
    final returned = submission.status == SubmissionStatus.returned;
    final note = submission.reviewNote;
    return GNote(
      key: const Key('review.verdict'),
      kind: returned ? GNoteKind.warn : GNoteKind.ok,
      text: [
        submissionStatusLabel(submission.status),
        if (returned && note != null && note.isNotEmpty) note,
      ].join(': '),
    );
  }
}

class _PhotoPager extends StatefulWidget {
  const _PhotoPager({required this.photos, required this.onRetry, super.key});

  final List<HomeworkPhoto> photos;

  /// Imzolangan havola eskirgan (1 soat) yoki tarmoq uzilgan — varaqni qayta so'rab, yangi havola olinadi.
  final VoidCallback onRetry;

  @override
  State<_PhotoPager> createState() => _PhotoPagerState();
}

class _PhotoPagerState extends State<_PhotoPager> {
  final _controller = PageController();

  /// Bitta sahifa ko'rinadi — kattalashtirish shu sahifaniki; sahifa almashganda boshlang'ich holatga qaytadi.
  final _zoom = TransformationController();
  int _page = 0;

  /// Kattalashtirilganda surish rasm ichida yuradi, sahifa almashmaydi.
  bool _zoomed = false;

  @override
  void dispose() {
    _controller.dispose();
    _zoom.dispose();
    super.dispose();
  }

  void _onZoomEnd(ScaleEndDetails _) {
    final zoomed = _zoom.value.getMaxScaleOnAxis() > 1.01;
    if (zoomed != _zoomed) setState(() => _zoomed = zoomed);
  }

  void _onPage(int page) => setState(() {
    _page = page;
    _zoom.value = Matrix4.identity();
    _zoomed = false;
  });

  @override
  Widget build(BuildContext context) {
    final photos = widget.photos;
    if (photos.isEmpty) {
      return const Center(
        child: GNote(key: Key('review.noPhotos'), kind: GNoteKind.warn, text: "Ishda rasm yo'q."),
      );
    }
    // Asl rasm 8 MB gacha — ekranning 2 barobari yetarli (kattalashtirishda ham o'qiladi), xotira tejaladi.
    final cacheWidth = (MediaQuery.sizeOf(context).width * MediaQuery.devicePixelRatioOf(context) * 2).round();
    return Column(
      children: [
        Expanded(
          child: ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: PageView.builder(
              key: const Key('review.photos'),
              controller: _controller,
              physics: _zoomed ? const NeverScrollableScrollPhysics() : null,
              itemCount: photos.length,
              onPageChanged: _onPage,
              itemBuilder: (context, index) => Semantics(
                label: 'Daftar rasmi ${index + 1} / ${photos.length}',
                image: true,
                child: InteractiveViewer(
                  transformationController: _zoom,
                  maxScale: 4,
                  onInteractionEnd: _onZoomEnd,
                  child: Image.network(
                    photos[index].url.toString(),
                    fit: BoxFit.contain,
                    cacheWidth: cacheWidth,
                    loadingBuilder: (context, child, progress) =>
                        progress == null ? child : const Center(child: CircularProgressIndicator()),
                    errorBuilder: (context, error, stack) => Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text("Rasmni ochib bo'lmadi", style: GText.caption),
                          const SizedBox(height: 8),
                          GButton(
                            key: const Key('review.photoRetry'),
                            label: 'Qayta yuklash',
                            kind: GButtonKind.ghost,
                            size: GButtonSize.md,
                            expand: false,
                            onPressed: widget.onRetry,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
        if (photos.length > 1) ...[
          const SizedBox(height: 12),
          ExcludeSemantics(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var i = 0; i < photos.length; i++)
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    margin: const EdgeInsets.symmetric(horizontal: 3),
                    width: i == _page ? 18 : 6,
                    height: 6,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(3),
                      color: i == _page ? GColors.text : const Color(0x4DFFFFFF),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

/// «Nega qaytaryapsiz?» (E14b): sabab yoki izoh majburiy — natija bitta matn bo'lib qaytadi.
class _ReturnSheet extends StatefulWidget {
  const _ReturnSheet({required this.name, required this.progress});

  final String name;
  final String progress;

  @override
  State<_ReturnSheet> createState() => _ReturnSheetState();
}

class _ReturnSheetState extends State<_ReturnSheet> {
  final _comment = TextEditingController();
  String? _reason;

  @override
  void initState() {
    super.initState();
    _comment.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final note = returnNote(_reason, _comment.text);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const GTile(icon: GIcons.arrowCounterClockwise, hue: GHue.orange),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${widget.name} · ${widget.progress}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: GText.label.copyWith(color: GHue.orange.icon),
                  ),
                  const SizedBox(height: 4),
                  Text('Nega qaytaryapsiz?', maxLines: 1, overflow: TextOverflow.ellipsis, style: GText.h2),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            const GIcon(GIcons.info, size: 15, color: GColors.textBody),
            const SizedBox(width: 6),
            Flexible(child: Text("Sabab o'quvchiga ko'rinadi", style: GText.caption)),
          ],
        ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final (index, reason) in returnReasons.indexed)
              PickChip(
                key: Key('review.reason.$index'),
                label: reason,
                selected: _reason == reason,
                onTap: () => setState(() => _reason = _reason == reason ? null : reason),
              ),
          ],
        ),
        const SizedBox(height: 12),
        GTextField(
          key: const Key('review.note'),
          label: 'Izoh (ixtiyoriy)',
          hint: '5-misol yechilmagan',
          controller: _comment,
          multiline: true,
          maxLength: _commentMax,
          textCapitalization: TextCapitalization.sentences,
        ),
        const SizedBox(height: 16),
        GButton(
          key: const Key('review.return.confirm'),
          label: 'Qaytarish',
          onPressed: note.isEmpty ? null : () => Navigator.of(context).pop(note),
        ),
      ],
    );
  }
}
