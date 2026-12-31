/** Did a unique key refuse the row? Drizzle puts the database's own error in `cause`. */
export function isDuplicate(error: unknown, key = ''): boolean {
  for (let at = error; at instanceof Error; at = at.cause)
    if ((at as { code?: string }).code === 'ER_DUP_ENTRY') return at.message.includes(key);
  return false;
}
