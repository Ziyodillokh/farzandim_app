import { isStoreReviewer, REAL_SCHOOL } from './demo-reviewer';

describe('isStoreReviewer (TZ U05, P23)', () => {
  it('faqat demo maktabdagi tekshiruvchi hisobi', () => {
    expect(isStoreReviewer({ storeReviewer: true, school: { isDemo: true } })).toBe(true);
    expect(isStoreReviewer({ storeReviewer: true, school: { isDemo: false } })).toBe(false);
    expect(isStoreReviewer({ storeReviewer: false, school: { isDemo: true } })).toBe(false);
    expect(isStoreReviewer(null)).toBe(false);
  });
});

describe('REAL_SCHOOL', () => {
  it('maktablararo hisobotlar demo maktabni olmaydi', () => {
    expect(REAL_SCHOOL).toEqual({ isDemo: false });
  });
});
