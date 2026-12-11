// «Parvoz Ustoz» to'siq javoblari (TZ E31): ilova `code` bo'yicha holat ekranini tanlaydi —
// MOBILE_PANEL_ONLY («Ish joyingiz — Maktab paneli»), MOBILE_NO_ASSIGNMENT («vakolat yo'q»), SCHOOL_SUSPENDED,
// APP_DISABLED (maktabda ilova vaqtincha o'chirilgan), PASSWORD_CHANGE_REQUIRED, LEADER_CODE_ONLY (rahbar parol bilan
// kirmaydi — paneldan bir martalik kod oladi). Ilovada 2FA yo'q (egasi qarori 2026-12-11): telefon TOTP_* kodlarini
// olmaydi.

import { HttpException, HttpStatus } from '@nestjs/common';

export function mobileError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ code, message }, status);
}

/** TZ U09: maktab bo'yicha o'chirish kaliti yoqilgan — sessiya saqlanadi, kalit o'chirilgach ilova yana ishlaydi. */
export function appDisabled(): HttpException {
  return mobileError(HttpStatus.FORBIDDEN, 'APP_DISABLED', 'The app is disabled for this school');
}

/**
 * Direktor / admin zaxira kirishda (parol bilan): parol yolg'iz rahbar rejimini ochmaydi va panel 2FA sini (Q13) chetlab
 * o'tmaydi — rahbar ilovani panelda olingan bir martalik kod bilan ulaydi. Faqat parol to'g'ri chiqqandan keyin.
 */
export function leaderCodeOnly(): HttpException {
  return mobileError(HttpStatus.FORBIDDEN, 'LEADER_CODE_ONLY', 'Leaders connect the app with a one-time code from the school panel');
}
