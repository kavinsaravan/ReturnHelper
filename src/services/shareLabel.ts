import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
export async function shareLabel(url: string, token: string) {
  const destination = FileSystem.cacheDirectory + 'demo-label.pdf';
  const result = await FileSystem.downloadAsync(url, destination, {
    headers: token ? {Authorization: `Bearer ${token}`} : {},
  });
  if (result.status !== 200) {
    throw new Error('Could not download the label.');
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('File sharing is unavailable on this device.');
  }
  await Sharing.shareAsync(destination, {mimeType: 'application/pdf'});
}
