import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
export async function pickEmail(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/plain', 'message/rfc822', 'text/html'],
    copyToCacheDirectory: true,
  });
  if (result.canceled) {
    return null;
  }
  const asset = result.assets[0];
  if ((asset.size || 0) > 1024 * 1024) {
    throw new Error('Choose an email file under 1 MB.');
  }
  return FileSystem.readAsStringAsync(asset.uri);
}
