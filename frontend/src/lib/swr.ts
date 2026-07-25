import api from './api';

/** Domyślny fetcher SWR korzystający z instancji Axios (z tokenem). */
export const fetcher = (url: string) => api.get(url).then((r) => r.data);
