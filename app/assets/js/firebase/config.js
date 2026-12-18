(function () {
  'use strict';

  var firebaseConfig = {
    apiKey: "AIzaSyDsimlcBO30D4pO7mCLHm_QpJFoOW7yJeQ",
    authDomain: "verde-os.firebaseapp.com",
    projectId: "verde-os",
    storageBucket: "verde-os.firebasestorage.app",
    messagingSenderId: "1073737150629",
    appId: "1:1073737150629:web:f123fc155caf2515259d4c",
    measurementId: "G-MCLS496GS6"
  };

  window.VERDE_FIREBASE_CONFIG = firebaseConfig;

  try {
    // Initialize Firebase
    if (!firebase.apps.length) {
      window.verdeFirebaseApp = firebase.initializeApp(firebaseConfig);
    } else {
      window.verdeFirebaseApp = firebase.app();
    }
    
    // Make auth and db accessible
    window.verdeAuth = firebase.auth();
    if (typeof firebase.firestore === 'function') {
      window.verdeDb = firebase.firestore();
      window.verdeFirestore = window.verdeDb; // Alias used by service.js sync engine
      
      // Supabase is the primary PostgreSQL realtime database for Verde OS.
      // Firestore synchronizeTabs persistence is disabled to prevent multi-megabyte localStorage mutation bloat.
    }
      
    console.log("[VERDE OS] Firebase Foundation Connected");
  } catch (error) {
    console.error("[VERDE OS] Firebase initialization error:", error);
  }
})();
