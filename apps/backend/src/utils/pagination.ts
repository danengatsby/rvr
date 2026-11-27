export const paginate = <T>(items: T[], page = 1, pageSize = 10) => {
  const start = (page - 1) * pageSize;
  const end = start + pageSize;

  return {
    items: items.slice(start, end),
    total: items.length,
    page,
    pageSize,
  };
};
