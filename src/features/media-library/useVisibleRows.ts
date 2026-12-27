import { useCallback, useState } from 'react';

export const artworkViewability = {
  itemVisiblePercentThreshold: 1,
  minimumViewTime: 75,
};

export function useVisibleRows() {
  const [visibleRows, setVisibleRows] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: readonly { key: string }[] }) => {
      setVisibleRows(new Set(viewableItems.map(item => item.key)));
    },
    [],
  );
  return { visibleRows, onViewableItemsChanged };
}
