export function calculateCost(
  inputTokens: number,
  outputTokens: number,
  inputPrice: number,
  outputPrice: number,
): number {
  return inputTokens * inputPrice + outputTokens * outputPrice;
}

export function money(value: number, digits = 4): string {
  return `¥${value.toFixed(digits)}`;
}

export function tokenPrice(value: number): string {
  return value.toFixed(7);
}
