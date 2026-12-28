import { Page, test } from "@playwright/test";

/**
 * API 도구: 대출 상환을 서버에 직접 보내고, 서버가 답한 상태 코드를 돌려준다 (POST /api/loans/:id/repayments).
 * 거절을 시험할 때도 쓰므로 성공인지 판정하지 않는다. 판정은 부른 쪽의 expect 줄에 둔다. (성공은 201)
 */
export async function repayLoanWithApi(
  page: Page,
  loanId: string,
  bankAccountId: string,
  dollars: number
): Promise<number> {
  return test.step("[api] repayLoanWithApi", async () => {
    const response = await page.request.post(`/api/loans/${loanId}/repayments`, {
      data: { bankAccountId, amount: dollars },
    });
    return response.status();
  });
}
