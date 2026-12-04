interface ContextDirectoryPaginationProps {
  page: number;
  totalPages: number;
  totalCount: number;
  itemLabel: string;
  loading: boolean;
  disabled: boolean;
  error?: string;
  onLoadMore: () => void;
}

/** Progressive disclosure for large hospital and department context directories. */
export function ContextDirectoryPagination({
  page,
  totalPages,
  totalCount,
  itemLabel,
  loading,
  disabled,
  error = "",
  onLoadMore
}: ContextDirectoryPaginationProps) {
  if (totalPages <= page) return null;

  return (
    <div className="context-directory-pagination">
      <p role="status">Page {page} of {totalPages} · {totalCount} {itemLabel} total</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      <button
        type="button"
        onClick={onLoadMore}
        disabled={disabled || loading}
        aria-label={`Load more ${itemLabel}`}
      >
        {loading ? `Loading more ${itemLabel}…` : `Load more ${itemLabel}`}
      </button>
    </div>
  );
}
