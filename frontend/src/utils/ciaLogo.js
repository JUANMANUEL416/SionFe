import { api } from 'src/boot/axios';

export async function fetchCiaLogoUrl() {
  try {
    const { data } = await api.get('/empresa/logo', { responseType: 'blob' });
    return URL.createObjectURL(data);
  } catch {
    return null;
  }
}

export function revokeCiaLogoUrl(url) {
  if (url) URL.revokeObjectURL(url);
}
