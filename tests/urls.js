// Where the tests find the app. run-all.js starts its own servers for this folder and passes
// their addresses in; a test run by hand uses the usual ports (see README.md).
module.exports = {
  APP: process.env.PACK_APP_URL || 'http://localhost:8124/',
  DEMO: process.env.PACK_DEMO_URL || 'http://localhost:8125/',
};
