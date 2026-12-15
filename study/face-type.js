/* ================================================================
   CODE INDEX — 코드 색인
   01. 글자의 실제 잉크 영역 중심 계산
   02. 캔버스 글자 출력
   ================================================================ */

/* 01. 글자의 실제 잉크 영역 중심 계산 */
export function centeredTextOrigin(ctx, text, centerX, centerY) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(text);
  return {
    x: centerX + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
    y: centerY + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
  };
}
/* 02. 캔버스 글자 출력 */
export function drawCenteredText(ctx, text, centerX, centerY) {
  const origin = centeredTextOrigin(ctx, text, centerX, centerY);
  ctx.fillText(text, origin.x, origin.y);
  return origin;
}
