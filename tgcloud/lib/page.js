export function page(rows, limit) {
  return { items: rows.slice(0, limit), hasMore: rows.length > limit };
}
