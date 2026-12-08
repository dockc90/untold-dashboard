import { NextRequest, NextResponse } from 'next/server';
import {
  buildDailyMorningIssue,
  getNewsletterStatus,
  renderNewsletterEmailHtml,
  renderNewsletterEmailText,
  renderUnsubscribeHtml,
  unsubscribeNewsletter,
} from '../../../../lib/newsletterService';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const unsub = req.nextUrl.searchParams.get('unsubscribe');
  if (unsub) {
    try {
      const res = await unsubscribeNewsletter(unsub);
      return new NextResponse(renderUnsubscribeHtml(res.email), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || '구독 해지 실패' }, { status: 400 });
    }
  }

  try {
    const forceRefresh = req.nextUrl.searchParams.get('force') === '1';
    const [status, issue] = await Promise.all([
      getNewsletterStatus(),
      buildDailyMorningIssue({ forceRefresh }),
    ]);
    return NextResponse.json(
      {
        status,
        issue,
        htmlPreview: renderNewsletterEmailHtml(issue),
        textBrief: renderNewsletterEmailText(issue),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || '뉴스레터 미리보기 생성 실패' }, { status: 500 });
  }
}
