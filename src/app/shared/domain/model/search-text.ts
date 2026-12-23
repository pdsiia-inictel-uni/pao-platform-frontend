/** Without accents or capitals: «Parinarí» is found typing «parinari». */
export function searchText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
