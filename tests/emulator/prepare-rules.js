// Copies ../../firestore.rules into this folder for the Firebase emulator,
// swapping the placeholder emails for the test accounts the tests sign up with.
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'firestore.rules'), 'utf8');
const out = src.replaceAll('you@example.com', 'david@test.com').replaceAll('regan@example.com', 'regan@test.com');
if (out === src) { console.error('Placeholder emails not found in firestore.rules'); process.exit(1); }
fs.writeFileSync(path.join(__dirname, 'firestore.rules'), out);
console.log('firestore.rules ready for the emulator');
