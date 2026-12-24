import { expect, Page, test } from "@playwright/test";
import { LoanInfo } from "./get-my-loans";

/**
 * API 도구: 대출을 받는다 (POST /api/loans). 금액은 달러, 정수다. 만들어진 대출을 돌려준다.
 * 대출이 되지 않으면(201이 아니면) 이 도구를 부른 줄에서 테스트가 멈춘다.
 */
export async function takeLoanWithApi(
  page: Page,
  input: {
    product: string;
    bankName: string;
    termMonths: number;
    bankAccountId: string;
    amount: number;
  }
): Promise<LoanInfo> {
  return test.step("[api] takeLoanWithApi", async () => {
    const response = await page.request.post("/api/loans", { data: input });
    expect(response.status()).toBe(201);
    return (await response.json()).loan;
  });
}
