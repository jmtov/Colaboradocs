import { createContext } from 'solid-js';
import type { SnackbarApi } from './snackbar.types';

export const SnackbarContext = createContext<SnackbarApi>();
