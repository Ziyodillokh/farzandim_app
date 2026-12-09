import { sniffImage } from '../homework/homework-image';
import { demoPhotoKey, DemoPhotoStore, prepareDemoPhotos } from './demo-photos';
import { buildDemoSchool, demoHomeworkId } from './demo-school.data';

describe('prepareDemoPhotos («Namuna maktabi» ish rasmlari)', () => {
  const plan = buildDemoSchool('2026-12-08');
  const math = demoHomeworkId('math-6b');
  const english = demoHomeworkId('eng-9a');

  function memoryStore() {
    const objects = new Map<string, { body: Buffer; type: string }>();
    const store: DemoPhotoStore = {
      upload: async (key, body, type) => {
        objects.set(key, { body, type });
      },
    };
    return { objects, store };
  }

  it("ombor ishlasa: matematikaga 2, ingliz tiliga 1 sahifa; har topshirilgan ishga o'sha rasmlar", async () => {
    const { objects, store } = memoryStore();
    const warn = jest.fn();

    const photos = await prepareDemoPhotos(plan, store, warn);

    expect(warn).not.toHaveBeenCalled();
    expect([...objects.keys()].sort()).toEqual(
      [demoPhotoKey(plan.school.id, math, 1), demoPhotoKey(plan.school.id, math, 2), demoPhotoKey(plan.school.id, english, 1)].sort(),
    );
    for (const { body, type } of objects.values()) {
      expect(type).toBe('image/png');
      expect(sniffImage(body)?.contentType).toBe('image/png');
    }
    const submissions = plan.submissions.filter((s) => s.assignmentId === math || s.assignmentId === english);
    expect(submissions.length).toBeGreaterThan(0);
    for (const s of submissions) {
      const own = photos.filter((p) => p.submissionId === s.id);
      expect(own.map((p) => p.position)).toEqual(s.assignmentId === math ? [0, 1] : [0]);
      for (const p of own) expect(p.size).toBe(objects.get(p.key)!.body.length);
    }
    expect(photos).toHaveLength(submissions.reduce((n, s) => n + (s.assignmentId === math ? 2 : 1), 0));
    expect(new Set(photos.map((p) => p.id)).size).toBe(photos.length);
  });

  it('deterministik: qayta tayyorlansa — bir xil identifikatorlar va kalitlar', async () => {
    const first = await prepareDemoPhotos(plan, memoryStore().store, jest.fn());
    const second = await prepareDemoPhotos(plan, memoryStore().store, jest.fn());
    expect(second).toEqual(first);
  });

  it("ombor xato bersa: ogohlantirish, rasm qatorlari yo'q (tiklash to'xtamaydi)", async () => {
    const upload = jest.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const warn = jest.fn();

    await expect(prepareDemoPhotos(plan, { upload }, warn)).resolves.toEqual([]);

    expect(upload).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('ECONNREFUSED'));
  });

  it("yarmida uzilsa: yuklanganlar qoladi, qolgan topshiriq rasmsiz, ogohlantirishda qaysi ish", async () => {
    const { objects, store } = memoryStore();
    const upload: DemoPhotoStore['upload'] = (key, body, type) =>
      key.includes(english) ? Promise.reject(new Error('disk full')) : store.upload(key, body, type);
    const warn = jest.fn();

    const photos = await prepareDemoPhotos(plan, { upload }, warn);

    expect(objects.size).toBe(2);
    expect(photos.length).toBeGreaterThan(0);
    const mathSubmissions = new Set(plan.submissions.filter((s) => s.assignmentId === math).map((s) => s.id));
    expect(photos.every((p) => mathSubmissions.has(p.submissionId))).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('eng-9a'));
  });

  it("ombor osilib qolsa: muddat tugaydi, ogohlantirish, rasm yo'q", async () => {
    const warn = jest.fn();
    const hanging: DemoPhotoStore = { upload: () => new Promise<void>(() => undefined) };

    await expect(prepareDemoPhotos(plan, hanging, warn, 5)).resolves.toEqual([]);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('timed out'));
  });

  it("ombor berilmasa: ogohlantirish, rasm yo'q", async () => {
    const warn = jest.fn();
    await expect(prepareDemoPhotos(plan, undefined, warn)).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
