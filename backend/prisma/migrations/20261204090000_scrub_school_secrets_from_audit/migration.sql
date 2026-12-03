-- TZ P01: eski `school.update` audit yozuvlarining before/after nusxalarida maktabning karta kaliti (shifrlangan),
-- ochiq sahifa va ichki maydonlari qolgan edi. Jadval tuzilmasi o'zgarmaydi — faqat shu kalitlar JSON ob'ektlaridan
-- olib tashlanadi. Qayta ishga tushirish xavfsiz (idempotent); JSON ob'ekt bo'lmagan qiymatlarga tegilmaydi.
UPDATE "school_audit_logs"
SET
  "before" = CASE
    WHEN jsonb_typeof("before") = 'object' THEN "before" - ARRAY['cardKey', 'publicId', 'publicPage', 'kioskSecret']
    ELSE "before"
  END,
  "after" = CASE
    WHEN jsonb_typeof("after") = 'object' THEN "after" - ARRAY['cardKey', 'publicId', 'publicPage', 'kioskSecret']
    ELSE "after"
  END
WHERE (jsonb_typeof("before") = 'object' AND "before" ?| ARRAY['cardKey', 'publicId', 'publicPage', 'kioskSecret'])
   OR (jsonb_typeof("after") = 'object' AND "after" ?| ARRAY['cardKey', 'publicId', 'publicPage', 'kioskSecret']);
