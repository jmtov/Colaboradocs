import { useContext } from 'solid-js';
import { SnackbarContext } from './snackbar.context';
import type { SnackbarApi } from './snackbar.types';

export function useSnackbar(): SnackbarApi {
  const api = useContext(SnackbarContext);
  if (!api) throw new Error('useSnackbar necesita un <SnackbarProvider>.');
  return api;
}
