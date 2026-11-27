import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';

export { createColumnHelper, type ColumnDef };

type DataTableProps<T extends object> = {
  data: T[];
  columns: ColumnDef<T, any>[];
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  virtualized?: boolean;
  rowHeight?: number;
  maxBodyHeight?: number;
  overscan?: number;
};

export const DataTable = <T extends object>({
  data,
  columns,
  onRowClick,
  rowClassName,
  virtualized = false,
  rowHeight = 72,
  maxBodyHeight = 560,
  overscan = 6,
}: DataTableProps<T>) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
  const rows = table.getRowModel().rows;
  const shouldVirtualize = virtualized && rows.length > 18;

  useEffect(() => {
    if (!shouldVirtualize) {
      setScrollTop(0);
      return;
    }

    const maxScrollTop = Math.max(0, rows.length * rowHeight - maxBodyHeight);

    if (scrollTop > maxScrollTop) {
      const nextScrollTop = maxScrollTop;

      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = nextScrollTop;
      }

      setScrollTop(nextScrollTop);
    }
  }, [maxBodyHeight, rowHeight, rows.length, scrollTop, shouldVirtualize]);

  const { endIndex, startIndex, topSpacerHeight, bottomSpacerHeight } = useMemo(() => {
    if (!shouldVirtualize) {
      return {
        startIndex: 0,
        endIndex: rows.length,
        topSpacerHeight: 0,
        bottomSpacerHeight: 0,
      };
    }

    const baseStartIndex = Math.floor(scrollTop / rowHeight);
    const startIndex = Math.max(0, baseStartIndex - overscan);
    const visibleCount = Math.ceil(maxBodyHeight / rowHeight) + overscan * 2;
    const endIndex = Math.min(rows.length, startIndex + visibleCount);

    return {
      startIndex,
      endIndex,
      topSpacerHeight: startIndex * rowHeight,
      bottomSpacerHeight: Math.max(0, (rows.length - endIndex) * rowHeight),
    };
  }, [maxBodyHeight, overscan, rowHeight, rows.length, scrollTop, shouldVirtualize]);

  const visibleRows = shouldVirtualize ? rows.slice(startIndex, endIndex) : rows;
  const columnCount = table.getVisibleLeafColumns().length || 1;

  if (data.length === 0) {
    return <div className="empty-state">Nu există date disponibile pentru acest modul.</div>;
  }

  return (
    <div
      ref={scrollContainerRef}
      className={`table-card ${shouldVirtualize ? 'table-card-scroll' : ''}`.trim()}
      onScroll={shouldVirtualize ? (event) => setScrollTop(event.currentTarget.scrollTop) : undefined}
      style={shouldVirtualize ? { maxHeight: `${maxBodyHeight}px` } : undefined}
    >
      <table className={`table ${shouldVirtualize ? 'table-sticky-head' : ''}`.trim()}>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th key={header.id}>
                  {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {shouldVirtualize && topSpacerHeight > 0 ? (
            <tr aria-hidden="true" className="table-spacer-row">
              <td colSpan={columnCount} style={{ height: `${topSpacerHeight}px`, padding: 0 }} />
            </tr>
          ) : null}
          {visibleRows.map((row) => (
            <tr
              key={row.id}
              className={[onRowClick ? 'table-row-clickable' : '', rowClassName?.(row.original) ?? ''].filter(Boolean).join(' ')}
              onClick={() => onRowClick?.(row.original)}
              style={shouldVirtualize ? { height: `${rowHeight}px` } : undefined}
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
              ))}
            </tr>
          ))}
          {shouldVirtualize && bottomSpacerHeight > 0 ? (
            <tr aria-hidden="true" className="table-spacer-row">
              <td colSpan={columnCount} style={{ height: `${bottomSpacerHeight}px`, padding: 0 }} />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
};
