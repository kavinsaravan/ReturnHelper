export function pickEmail(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.eml,.html,text/plain,text/html,message/rfc822';
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      try {
        const file = input.files?.[0];
        if (!file) {
          return resolve(null);
        }
        if (file.size > 1024 * 1024) {
          throw new Error('Choose an email file under 1 MB.');
        }
        resolve(await file.text());
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}
