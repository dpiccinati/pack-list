// Paste your Firebase web config here (SETUP.md, step 4).
// While this is null the app runs in DEMO MODE: everything is saved on this
// device only and nothing syncs.
export const firebaseConfig = {
  apiKey: "AIzaSyA35l3gipVZJo81-pPi3HuTuD9EiUSWNM0",
  authDomain: "pack-list-f2dfe.firebaseapp.com",
  projectId: "pack-list-f2dfe",
  storageBucket: "pack-list-f2dfe.firebasestorage.app",
  messagingSenderId: "767896834202",
  appId: "1:767896834202:web:d5e86bb30faa1087f2cf23"
};

/* It will look like this when filled in:
export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
*/

// All of your family's data lives under households/<HOUSEHOLD_ID> in Firestore.
export const HOUSEHOLD_ID = 'family';
