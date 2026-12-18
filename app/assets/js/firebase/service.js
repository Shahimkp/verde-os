(function () {
  'use strict';

  window.VerdeFirebaseService = {
    getCollection: function(collectionName) {
      if (!window.verdeFirestore) return null;
      return window.verdeFirestore.collection(collectionName);
    },
    
    getDocument: function(collectionName, docId) {
      if (!window.verdeFirestore) return Promise.reject("Firestore not initialized");
      return window.verdeFirestore.collection(collectionName).doc(docId).get();
    },
    
    createDocument: function(collectionName, data, docId) {
      if (!window.verdeFirestore) return Promise.reject("Firestore not initialized");
      
      data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      data.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
      
      if (docId) {
        return window.verdeFirestore.collection(collectionName).doc(docId).set(data);
      } else {
        return window.verdeFirestore.collection(collectionName).add(data);
      }
    },
    
    updateDocument: function(collectionName, docId, data) {
      if (!window.verdeFirestore) return Promise.reject("Firestore not initialized");
      
      data.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
      return window.verdeFirestore.collection(collectionName).doc(docId).update(data);
    },
    
    deleteDocument: function(collectionName, docId) {
      if (!window.verdeFirestore) return Promise.reject("Firestore not initialized");
      return window.verdeFirestore.collection(collectionName).doc(docId).delete();
    },
    
    subscribeToCollection: function(collectionName, callback) {
      if (!window.verdeFirestore) return function() {};
      
      return window.verdeFirestore.collection(collectionName)
        .onSnapshot(function(snapshot) {
          var docs = [];
          snapshot.forEach(function(doc) {
            docs.push(Object.assign({ id: doc.id }, doc.data()));
          });
          callback(docs);
        }, function(error) {
          console.error("Error subscribing to collection:", error);
        });
    },

    // Step 6 — VERIFY FIREBASE CONNECTION
    testConnection: function() {
      if (!window.verdeFirestore) {
        console.error('[VERDE OS] Firebase connection test failed: Firestore not initialized.');
        return;
      }
      
      console.log('[VERDE OS] Testing Firebase connection...');
      // Safe development-only test that doesn't overwrite data
      // We will try to read from a non-existent or test collection just to verify network connectivity
      window.verdeFirestore.collection('_system_test_').limit(1).get()
        .then(function() {
          console.log('[VERDE OS] Firebase connection test SUCCESSFUL. Ready for Phase 2.');
        })
        .catch(function(error) {
          console.error('[VERDE OS] Firebase connection test FAILED. Check permissions/config.', error);
        });
    },

    // Step 4 — UNIVERSAL REALTIME SYNC ENGINE (RETIRED IN FAVOR OF SUPABASE REALTIME)
    startRealtimeSync: function() {
      // Supabase is the primary PostgreSQL realtime database for Verde OS with zero quota limits.
      // Firestore listeners and collection polling are completely deactivated to eliminate quota exhaustion.
      console.log('[VERDE OS] Supabase is primary cloud database. Firebase Firestore Realtime sync is permanently disabled.');
      return;
    },

    // Step 5 - UNIVERSAL MIGRATION UTILITY
    migrateAllModules: function() {
      return new Promise(function(resolve, reject) {
        console.log('[VERDE OS] Starting Universal Migration to Firestore...');
        if (!window.verdeFirestore) return reject("Firestore not initialized");

        var modulesToMigrate = [
          { key: 'verde_os_notifications', coll: 'notifications' },
          { key: 'verde_os_crm_leads', coll: 'crm_leads' },
          { key: 'verde_os_crm_clients', coll: 'crm_clients' },
          { key: 'verde_os_crm_partners', coll: 'crm_partners' },
          { key: 'verde_os_crm_proposals', coll: 'crm_proposals' },
          { key: 'verde_os_projects', coll: 'projects' },
          { key: 'verde_os_tasks', coll: 'tasks' },
          { key: 'verde_os_finance_transactions', coll: 'finance_invoices' },
          { key: 'verde_finance_invoices', coll: 'finance_invoices' },
          { key: 'verde_finance_expenses', coll: 'finance_expenses' },
          { key: 'verde_finance_payments', coll: 'finance_payments' },
          { key: 'verde_os_team_employees', coll: 'team_employees' },
          { key: 'verde_os_team_attendance', coll: 'team_attendance' },
          { key: 'verde_os_team_leaves', coll: 'team_leaves' },
          { key: 'verde_os_team_payroll', coll: 'finance_payroll' },
          { key: 'verde_os_marketing', coll: 'marketing_campaigns' },
          { key: 'verde_os_meetings', coll: 'meetings' },
          { key: 'verde_os_reports', coll: 'reports' },
          { key: 'verde_os_team_chat_messages', coll: 'team_chat_messages' }
        ];

        function commitMigrationInChunks(ops) {
          if (!ops || !ops.length) return Promise.resolve();
          var chunkSize = 450;
          var promises = [];
          for (var i = 0; i < ops.length; i += chunkSize) {
            var chunk = ops.slice(i, i + chunkSize);
            var batch = window.verdeFirestore.batch();
            chunk.forEach(function(op) {
              batch.set(op.ref, op.data, { merge: true });
            });
            promises.push(batch.commit());
          }
          return Promise.all(promises);
        }

        var promises = modulesToMigrate.map(function(mod) {
          return new Promise(function(res) {
            var raw = localStorage.getItem(mod.key);
            var items = [];
            try { if (raw) items = JSON.parse(raw); } catch(e) {}
            
            if (!items || !items.length) {
              console.log('[VERDE OS] Skipping ' + mod.coll + ': No local data.');
              return res({ coll: mod.coll, total: 0, migrated: 0 });
            }

            var ops = [];
            var migrated = 0;

            items.forEach(function(item) {
              if (!item.id) return;
              var docRef = window.verdeFirestore.collection(mod.coll).doc(item.id);
              var data = Object.assign({}, item);
              data.migratedAt = firebase.firestore.FieldValue.serverTimestamp();
              ops.push({ ref: docRef, data: data });
              migrated++;
            });

            commitMigrationInChunks(ops).then(function() {
              console.log('[VERDE OS] Migrated ' + migrated + ' items to ' + mod.coll);
              res({ coll: mod.coll, total: items.length, migrated: migrated });
            }).catch(function(e) {
              console.error('[VERDE OS] Failed to migrate ' + mod.coll, e);
              res({ coll: mod.coll, total: items.length, migrated: 0, error: e });
            });
          });
        });

        Promise.all(promises).then(function(results) {
          console.log('[VERDE OS] Universal Migration Complete!', results);
          resolve(results);
        });
      });
    }
  };

  // Run connection test after a short delay to ensure everything is loaded
  setTimeout(function() {
    if (window.VerdeFirebaseService && window.VerdeFirebaseService.testConnection) {
      window.VerdeFirebaseService.testConnection();
    }
  }, 2000);

  // NOTE: Migration is now manual-only. Run in browser console when needed:
  // window.VerdeFirebaseService.migrateAllModules();

})();
