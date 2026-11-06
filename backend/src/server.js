require('dotenv').config({path: '.env.local'});
require('dotenv').config();
const {createApp} = require('./app');
const app = createApp();
const port = Number(process.env.PORT) || 5000;
app.locals.workflow
  .recover()
  .then(() => {
    app.listen(port, process.env.HOST || '127.0.0.1', () =>
      console.log(`ReturnsRunner API: http://localhost:${port}/api`),
    );
  })
  .catch((error) => {
    console.error('Cannot load persisted return data:', error.message);
    process.exitCode = 1;
  });
