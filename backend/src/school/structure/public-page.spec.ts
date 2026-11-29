import {
  normalizePublicId,
  PUBLIC_ID_ALPHABET,
  PUBLIC_ID_PATTERN,
  publicPageSchema,
  publicPageUrl,
  randomPublicId,
  readPublicPage,
  toPublicSchoolView,
} from './public-page';

const school = {
  name: '14-maktab',
  shortName: '14-M',
  city: 'Toshkent',
  address: 'Chilonzor 5',
  phone: '+998 71 200 00 14',
  logo: null,
  latitude: 41.3,
  longitude: 69.2,
  publicPage: null as unknown,
};

describe('public page id', () => {
  it('generates 8 unambiguous characters', () => {
    for (let i = 0; i < 200; i += 1) {
      const id = randomPublicId();
      expect(id).toMatch(PUBLIC_ID_PATTERN);
      expect(id).not.toMatch(/[01OIL]/);
    }
  });

  it('uses the injected random source across the whole alphabet', () => {
    expect(randomPublicId(() => 0)).toBe('22222222');
    expect(randomPublicId((_min, max) => max - 1)).toBe('ZZZZZZZZ');
    expect(PUBLIC_ID_ALPHABET).toHaveLength(31);
  });

  it('normalizes scanned values and rejects junk', () => {
    expect(normalizePublicId('ab3c-d4ef ')).toBe('AB3CD4EF');
    expect(normalizePublicId('DEMO')).toBeNull();
    expect(normalizePublicId('AB3CD4E0')).toBeNull();
    expect(normalizePublicId('../../etc')).toBeNull();
  });

  it('builds the card QR url', () => {
    expect(publicPageUrl('AB3CD4EF')).toBe('https://farzandimedu.uz/k/?s=AB3CD4EF');
  });
});

describe('publicPageSchema', () => {
  it('fills defaults for an empty page', () => {
    expect(publicPageSchema.parse({})).toEqual({
      about: '',
      founded: 0,
      grades: '',
      languages: '',
      hours: '',
      director: '',
      highlights: [],
      website: '',
      telegram: '',
      instagram: '',
      email: '',
      showMap: false,
    });
  });

  it('normalizes links and handles', () => {
    const page = publicPageSchema.parse({
      website: 'maktab14.uz/',
      telegram: 'https://t.me/maktab14_uz',
      instagram: '@maktab.14',
      highlights: ['IT sinf', '', 'Robototexnika'],
    });
    expect(page.website).toBe('https://maktab14.uz');
    expect(page.telegram).toBe('maktab14_uz');
    expect(page.instagram).toBe('maktab.14');
    expect(page.highlights).toEqual(['IT sinf', 'Robototexnika']);
  });

  it('upgrades http to https and rejects non-urls', () => {
    expect(publicPageSchema.parse({ website: 'http://a.uz/x' }).website).toBe('https://a.uz/x');
    expect(publicPageSchema.safeParse({ website: 'not a site' }).success).toBe(false);
    expect(publicPageSchema.safeParse({ website: 'javascript:alert(1)' }).success).toBe(false);
    expect(publicPageSchema.safeParse({ website: 'https://user:pw@a.uz' }).success).toBe(false);
  });

  it('rejects bad handles, emails and over-long text', () => {
    expect(publicPageSchema.safeParse({ telegram: 't.me/<script>' }).success).toBe(false);
    expect(publicPageSchema.safeParse({ email: 'nope' }).success).toBe(false);
    expect(publicPageSchema.safeParse({ about: 'x'.repeat(1201) }).success).toBe(false);
    expect(publicPageSchema.safeParse({ highlights: Array(9).fill('a') }).success).toBe(false);
  });
});

describe('toPublicSchoolView', () => {
  it('exposes only public fields and hides the map unless enabled', () => {
    const view = toPublicSchoolView({ ...school, publicPage: { about: 'Salom' } });
    expect(view).toMatchObject({ name: '14-maktab', about: 'Salom', map: null });
    expect(view).not.toHaveProperty('showMap');
    for (const secret of ['code', 'kioskSecret', 'cardKey', 'zoneRadiusM', 'publicPage']) {
      expect(view).not.toHaveProperty(secret);
    }
  });

  it('shows the map point only when enabled and set', () => {
    expect(toPublicSchoolView({ ...school, publicPage: { showMap: true } }).map).toEqual({ lat: 41.3, lng: 69.2 });
    expect(toPublicSchoolView({ ...school, latitude: null, publicPage: { showMap: true } }).map).toBeNull();
  });

  it('falls back to an empty page for corrupted JSON', () => {
    expect(readPublicPage({ founded: 'abc' }).founded).toBe(0);
    expect(readPublicPage('garbage').about).toBe('');
  });
});
