import { expect, Page, test } from "@playwright/test";

/**
 * 공통 코드: 자동이체 화면을 열고, 다른 회원에게 보내는 자동이체의 받는 사람, 금액(달러), 날, 메모를 채운다.
 * 받는 사람은 아이디로 찾아서 id 로 고른다. 계좌는 처음 골라진 것을 그대로 쓴다.
 * 등록 버튼은 누르지 않는다. (누르는 것은 부른 쪽의 일이다)
 */
export async function fillAutoTransfer(
  page: Page,
  receiver: { id: string; username: string },
  input: { amountText: string; dayOfMonth: number; memo: string }
) {
  return test.step("[common] fillAutoTransfer", async () => {
    await page.goto("/auto-transfers");
    await page.getByTestId("user-list-search-input").fill(receiver.username);
    await page.getByTestId(`user-list-item-${receiver.id}`).click();
    await expect(page.getByTestId("auto-transfer-receiver")).toBeVisible();
    await page.getByTestId("auto-transfer-amount-input").fill(input.amountText);
    await page.getByTestId("auto-transfer-day").click();
    await page.getByTestId(`auto-transfer-day-${input.dayOfMonth}`).click();
    await page.getByTestId("auto-transfer-memo-input").fill(input.memo);
  });
}

/**
 * 공통 코드: "자동이체 등록"을 누르고, 확인 창에 비밀번호를 쓰고, "등록"을 누른다.
 * 누르기까지만 한다: 등록됐는지, 오류 문구가 나왔는지는 부른 쪽이 판정한다.
 */
export async function confirmAutoTransfer(page: Page, password: string) {
  return test.step("[common] confirmAutoTransfer", async () => {
    await page.getByTestId("auto-transfer-submit").click();
    await expect(page.getByTestId("auto-transfer-confirm-dialog")).toBeVisible();
    await page.getByTestId("auto-transfer-confirm-password").fill(password);
    await page.getByTestId("auto-transfer-confirm-confirm").click();
  });
}

/**
 * 공통 코드: 자동이체 화면(/auto-transfers)에서 자동이체 하나를 해지한다.
 * 상태가 "해지됨"으로 바뀌는 것으로 성공을 판정한다.
 */
export async function cancelAutoTransfer(page: Page, autoTransferId: string) {
  return test.step("[common] cancelAutoTransfer", async () => {
    await page.getByTestId(`auto-transfer-cancel-${autoTransferId}`).click();
    await expect(page.getByTestId(`auto-transfer-status-${autoTransferId}`)).toHaveText("해지됨");
  });
}
