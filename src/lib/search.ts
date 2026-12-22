export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\p{Mark}\p{Dash_Punctuation}\s'’]/gu, '');
}
