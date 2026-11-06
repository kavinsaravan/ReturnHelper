const fs = require('fs');
for (const [source, destination] of [
  ['.env.example', '.env'],
  ['backend/.env.example', 'backend/.env.local'],
]) {
  if (!fs.existsSync(destination)) {
    fs.copyFileSync(source, destination);
    console.log(`Created ${destination}`);
  } else console.log(`Kept existing ${destination}`);
}
