export async function shareLabel(url: string, token: string) {
  const response = await fetch(url, {
    headers: token ? {Authorization: `Bearer ${token}`} : {},
  });
  if (!response.ok) {
    throw new Error('Could not download the label.');
  }
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'demo-label.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
}
