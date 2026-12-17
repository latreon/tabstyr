import { shallowRef, type ShallowRef } from 'vue';
import * as repo from '@/lib/db/repo';

// One read of every stored icon per page, shared by all FaviconChip instances.
const favicons = shallowRef<Record<string, string>>({});
let isLoading = false;

export function useCapturedFavicons(): ShallowRef<Record<string, string>> {
  if (!isLoading) {
    isLoading = true;
    repo.getAllFavicons().then(
      (stored) => { favicons.value = stored; },
      () => { isLoading = false; },
    );
  }
  return favicons;
}
