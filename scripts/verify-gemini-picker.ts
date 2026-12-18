import assert from "node:assert/strict";
import { chromium } from "playwright";
import { AiPlanningChatModel as M, GeminiChatSelector } from "../src/types.js";
import { encodeGeminiChatModel } from "../src/constants/geminiChatModels.js";
import { selectGeminiThinkingModel as select } from "../src/server/services/geminiModelService.js";
import { GEMINI_VERIFICATION_FORMATS as fixture } from "./geminiVerificationTexts.js";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  await page.setContent(`
    <rich-textarea><div contenteditable="true">Bản nháp</div></rich-textarea>
    <button hidden data-test-id="bard-mode-menu-button">4 Hydrogen</button>
    <button id="picker" aria-haspopup="menu">Neon</button>
    <button>Try Pro</button><model-response><button>Carbon</button></model-response>
    <div role="menu" id="models" hidden>
      <button data-model="Tự động">Tự động<br>Thích ứng với nhu cầu của bạn</button>
      <button data-model="Helium" aria-label="Trợ giúp hằng ngày">Trợ giúp hằng ngày<br>Helium</button>
      <button data-model="Neon">✓ Phân tích sâu hơn<br>Neon</button>
      <button data-model="Carbon">Lập trình và xử lý công việc phức tạp<br>Carbon</button>
      <button id="thinking">Cấp độ tư duy<br><span id="summary">Thấp</span></button>
    </div>
    <div role="listbox" id="levels" hidden>
      <button>Thấp</button><button>Trung bình</button><button>Cao</button>
    </div>
    <script>
      function hideMenus() { models.hidden = levels.hidden = true }
      picker.onclick = () => models.hidden = !models.hidden;
      document.onkeydown = e => { if (e.key === 'Escape') hideMenus() };
      for (const row of models.querySelectorAll('[data-model]')) row.onclick = () => {
        picker.textContent = row.dataset.model; hideMenus();
      };
      thinking.onclick = () => levels.hidden = false;
      levels.onclick = e => { summary.textContent = e.target.textContent; hideMenus() };
    </script>`);
  for (const [id, name] of [[M.GeminiFlash, "Helium"], [M.GeminiAuto, "Tự động"], [M.GeminiPro, "Carbon"], [M.GeminiNeon, "Neon"]] as const) {
    await select(page, id);
    assert.equal(await page.locator("#picker").innerText(), name);
  }
  for (const [value, name] of [["low", "Thấp"], ["medium", "Trung bình"], ["high", "Cao"]] as const) {
    await select(page, encodeGeminiChatModel(M.GeminiNeon, value));
    assert.equal(await page.locator("#summary").textContent(), name);
    assert.equal(await page.locator("#models:visible, #levels:visible").count(), 0);
  }
  await page.locator("#summary").evaluate(el => el.textContent = "Thấp");
  await select(page, encodeGeminiChatModel(M.GeminiNeon, "high"));
  assert.equal(await page.locator("#summary").textContent(), "Cao");
  assert.equal(await page.locator("rich-textarea").innerText(), "Bản nháp");
  await page.setContent(fixture.PICKER_HTML('"ready"', JSON.stringify([{ value: M.GeminiFlash, label: "4 Hydrogen" }]),
    JSON.stringify([{ value: "low", label: "Low" }, { value: "high", label: "High" }]), "true", "Thinking level", "Selected"));
  await select(page, encodeGeminiChatModel(M.GeminiFlash, "high"));
  assert.equal(await page.evaluate(() => (window as any).level), "high");
  await page.setContent(`
    <rich-textarea hidden><div contenteditable="true"></div></rich-textarea>
    <textarea data-testid="prompt-input">draft</textarea>
    <button hidden aria-label="Send"></button><button data-test-id="send-button">Gửi</button>`);
  assert.equal(await page.locator(GeminiChatSelector.Input).filter({ visible: true }).inputValue(), "draft");
  assert.equal(await page.locator(GeminiChatSelector.SendButton).filter({ visible: true }).innerText(), "Gửi");
  console.log("Gemini picker passed");
} finally {
  await browser.close();
}
